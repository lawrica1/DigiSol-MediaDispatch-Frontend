/** Argon2id parameters (OWASP Password Storage Cheat Sheet minimum: m=19 MiB, t=2, p=1). Shared by API and seed. */
export const ARGON2_OPTIONS = { type: 2 as const, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

/** Password policy (ASVS 5.0 V6.2): at least 12 characters, at most 128, no composition rules, breached-list check. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
