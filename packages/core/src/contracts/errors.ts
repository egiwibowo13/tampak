import { z } from './zod.ts';

export const errorCodeSchema = z.enum([
  // File
  'file_too_large',
  'too_many_rows',
  'file_locked',
  'file_corrupt',
  'unsupported_format',
  'no_table',
  // Storage and data engine
  'quota_exceeded',
  'version_conflict',
  'engine_load_failed',
  'invalid_spec',
  // Server
  'not_signed_in',
  'invalid_request',
  'not_found',
  'ai_limit_reached',
  'key_missing',
  'key_rejected',
  'provider_failed',
  'invalid_ai_response',
  // General
  'network',
  'unknown',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Error body from Edge Functions and workers. `message` is ready to show to the user. */
export const errorBodySchema = z.strictObject({ code: errorCodeSchema, message: z.string() });
export type ErrorBody = z.infer<typeof errorBodySchema>;

const NAME_PREFIX = 'AppError:';

/**
 * Comlink only forwards `name`, `message`, and `stack`, so `code` is kept in `name` to survive the
 * worker boundary. Use `readAppError` to get it back.
 */
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = `${NAME_PREFIX}${code}`;
  }
}

export function readAppError(e: unknown): ErrorBody | null {
  if (!(e instanceof Error) || !e.name.startsWith(NAME_PREFIX)) return null;
  const code = errorCodeSchema.safeParse(e.name.slice(NAME_PREFIX.length));
  return code.success ? { code: code.data, message: e.message } : null;
}
