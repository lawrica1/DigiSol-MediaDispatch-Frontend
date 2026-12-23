/**
 * Application error with a stable machine code, an HTTP status and a plain-language message key.
 * Messages shown to users are looked up by `code` in the i18n catalogue (EN/FR); `detail` is for logs only.
 */
export type ErrorCode =
  | 'validation_failed'
  | 'unauthenticated'
  | 'mfa_required'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'account_locked'
  | 'bot_check_failed'
  | 'csrf_failed'
  | 'payload_too_large'
  | 'provider_unavailable'
  | 'read_only'
  | 'tenant_suspended'
  | 'hardware_key_required'
  | 'internal';

const STATUS: Record<ErrorCode, number> = {
  validation_failed: 422,
  unauthenticated: 401,
  mfa_required: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  account_locked: 423,
  bot_check_failed: 403,
  csrf_failed: 403,
  payload_too_large: 413,
  provider_unavailable: 503,
  read_only: 403,
  tenant_suspended: 403,
  hardware_key_required: 403,
  internal: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields: Record<string, string> | undefined;

  constructor(code: ErrorCode, detail?: string, fields?: Record<string, string>) {
    super(detail ?? code);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS[code];
    this.fields = fields;
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
