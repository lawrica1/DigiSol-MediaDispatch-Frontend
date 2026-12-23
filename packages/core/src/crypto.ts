import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/** URL-safe random token (default 32 bytes = 256 bits). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** SHA-256 hex digest; used to store bearer tokens (refresh, magic link, invitations) without keeping them in clear. */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hmac(secret: string | Buffer, value: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export interface Sealed {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

/** AES-256-GCM with a 96-bit random IV. `aad` binds the ciphertext to its context (e.g. tenant and record id). */
export function seal(key: Buffer, plaintext: Buffer, aad?: string): Sealed {
  if (key.length !== 32) throw new RangeError('key must be 32 bytes');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  if (aad) c.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([c.update(plaintext), c.final()]);
  return { ciphertext, iv, authTag: c.getAuthTag() };
}

export function open(key: Buffer, s: Sealed, aad?: string): Buffer {
  if (s.authTag.length !== 16) throw new Error('invalid auth tag length');
  const d = createDecipheriv('aes-256-gcm', key, s.iv, { authTagLength: 16 });
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(s.authTag);
  return Buffer.concat([d.update(s.ciphertext), d.final()]);
}

/** Packs a sealed value into one buffer: version(1) | iv(12) | tag(16) | ciphertext. */
export function pack(s: Sealed): Uint8Array<ArrayBuffer> {
  return new Uint8Array(Buffer.concat([Buffer.from([1]), s.iv, s.authTag, s.ciphertext]));
}

export function unpack(bytes: Uint8Array): Sealed {
  const b = Buffer.from(bytes);
  if (b.length < 29 || b[0] !== 1) throw new Error('unsupported sealed format');
  return { iv: b.subarray(1, 13), authTag: b.subarray(13, 29), ciphertext: b.subarray(29) };
}

/**
 * Envelope encryption: each tenant has a random data key stored encrypted with the master key (which lives
 * outside the database). Secrets (channel tokens, TOTP seeds, webhook secrets) are sealed with the data key.
 */
export class KeyRing {
  readonly #master: Buffer;
  readonly #previous: Buffer[];
  /**
   * `previousBase64` lists retired master keys that may still be read during a key rotation (runbook R7):
   * new values are always sealed with the current key; reads fall back to the retired keys in order.
   */
  constructor(masterKeyBase64: string, previousBase64: readonly string[] = []) {
    const decode = (k: string) => {
      const b = Buffer.from(k, 'base64');
      if (b.length !== 32) throw new RangeError('master key must be 32 bytes');
      return b;
    };
    this.#master = decode(masterKeyBase64);
    this.#previous = previousBase64.map(decode);
  }
  #open(packed: Uint8Array, context: string): Buffer {
    const s = unpack(packed);
    try {
      return open(this.#master, s, context);
    } catch (err) {
      for (const k of this.#previous) {
        try {
          return open(k, s, context);
        } catch {
          // try the next retired key
        }
      }
      throw err;
    }
  }
  newDataKey(tenantId: string): { plain: Buffer; wrapped: Uint8Array<ArrayBuffer> } {
    const plain = randomBytes(32);
    return { plain, wrapped: this.wrapDataKey(tenantId, plain) };
  }
  wrapDataKey(tenantId: string, plain: Buffer): Uint8Array<ArrayBuffer> {
    return pack(seal(this.#master, plain, `tenant:${tenantId}`));
  }
  unwrap(tenantId: string, wrapped: Uint8Array): Buffer {
    return this.#open(wrapped, `tenant:${tenantId}`);
  }
  /** Seals platform-level secrets (e.g. a user's TOTP seed) directly with the master key. */
  sealPlatform(plain: string, context: string): Uint8Array<ArrayBuffer> {
    return pack(seal(this.#master, Buffer.from(plain, 'utf8'), context));
  }
  openPlatform(packed: Uint8Array, context: string): string {
    return this.#open(packed, context).toString('utf8');
  }
  /** True when the value is sealed with the current master key (no rotation needed). */
  isCurrent(packed: Uint8Array, context: string): boolean {
    try {
      open(this.#master, unpack(packed), context);
      return true;
    } catch {
      return false;
    }
  }
}

/** Seals a JSON value (e.g. a channel's OAuth tokens) with a tenant data key; `aad` binds it to its record. */
export function sealJson(key: Buffer, value: unknown, aad: string): Sealed {
  return seal(key, Buffer.from(JSON.stringify(value), 'utf8'), aad);
}

export function openJson<T = unknown>(key: Buffer, s: Sealed, aad: string): T {
  return JSON.parse(open(key, s, aad).toString('utf8')) as T;
}
