import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hmac,
  KeyRing,
  open,
  pack,
  randomToken,
  safeEqual,
  seal,
  sealJson,
  openJson,
  sha256,
  unpack,
} from './crypto.js';

describe('crypto', () => {
  it('seals and opens with AES-256-GCM and binds the context', () => {
    const key = randomBytes(32);
    const s = seal(key, Buffer.from('secret'), 'ctx-a');
    expect(open(key, s, 'ctx-a').toString()).toBe('secret');
    expect(() => open(key, s, 'ctx-b')).toThrow();
    expect(() => open(randomBytes(32), s, 'ctx-a')).toThrow();
    expect(() => seal(randomBytes(16), Buffer.from('x'))).toThrow(RangeError);
  });
  it('detects tampering of packed values', () => {
    const key = randomBytes(32);
    const packed = pack(seal(key, Buffer.from('token')));
    packed[packed.length - 1]! ^= 1;
    expect(() => open(key, unpack(packed))).toThrow();
    expect(() => unpack(new Uint8Array([2, 0, 0]))).toThrow();
  });
  it('wraps per-tenant data keys under the master key (envelope encryption)', () => {
    const ring = new KeyRing(randomBytes(32).toString('base64'));
    const { plain, wrapped } = ring.newDataKey('t1');
    expect(ring.unwrap('t1', wrapped)).toEqual(plain);
    expect(() => ring.unwrap('t2', wrapped)).toThrow();
    const sealed = ring.sealPlatform('JBSWY3DP', 'totp:u1');
    expect(ring.openPlatform(sealed, 'totp:u1')).toBe('JBSWY3DP');
    expect(() => ring.openPlatform(sealed, 'totp:u2')).toThrow();
    expect(() => new KeyRing('c2hvcnQ=')).toThrow(RangeError);
  });
  it('provides tokens, hashes and constant-time comparison', () => {
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hmac('k', 'v')).toBe(hmac('k', 'v'));
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('channel token sealing', () => {
  it('seals JSON secrets with a tenant data key bound to the record', () => {
    const key = randomBytes(32);
    const s = sealJson(key, { accessToken: 'a', refreshToken: 'r' }, 'channel:c1');
    expect(openJson(key, s, 'channel:c1')).toEqual({ accessToken: 'a', refreshToken: 'r' });
    expect(() => openJson(key, s, 'channel:c2')).toThrow();
  });
  it('reads values sealed with a retired master key and re-seals them with the current one', () => {
    const oldKey = randomBytes(32).toString('base64');
    const newKey = randomBytes(32).toString('base64');
    const before = new KeyRing(oldKey);
    const { plain, wrapped } = before.newDataKey('t1');
    const totp = before.sealPlatform('JBSWY3DP', 'totp:u1');
    expect(() => new KeyRing(newKey).unwrap('t1', wrapped)).toThrow();
    const during = new KeyRing(newKey, [oldKey]);
    expect(during.unwrap('t1', wrapped)).toEqual(plain);
    expect(during.openPlatform(totp, 'totp:u1')).toBe('JBSWY3DP');
    expect(during.isCurrent(wrapped, 'tenant:t1')).toBe(false);
    const rewrapped = during.wrapDataKey('t1', during.unwrap('t1', wrapped));
    expect(during.isCurrent(rewrapped, 'tenant:t1')).toBe(true);
    expect(new KeyRing(newKey).unwrap('t1', rewrapped)).toEqual(plain);
    expect(() => during.unwrap('t2', wrapped)).toThrow();
    expect(() => new KeyRing(newKey, ['c2hvcnQ='])).toThrow(RangeError);
  });
});
