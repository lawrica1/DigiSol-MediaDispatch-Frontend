import { uuidv7 } from 'uuidv7';

/** Returns a new time-ordered UUIDv7 (RFC 9562). PostgreSQL 16 has no native uuidv7(), so ids are minted here. */
export function newId(): string {
  return uuidv7();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** True when the value is a syntactically valid UUID (any version 1-8). */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}
