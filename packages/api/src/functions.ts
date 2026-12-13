/** Calls an Edge Function. Failures become an `AppError` with a message for the user. */
import { AppError, errorBodySchema } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError } from './errors.ts';

export async function invokeFunction<T>(
  client: TampakClient,
  name: string,
  method: 'GET' | 'POST' | 'DELETE',
  body?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await client.functions.invoke<T>(name, {
    method,
    ...(body ? { body } : {}),
  });
  if (error) {
    if (error.name === 'FunctionsFetchError') throw appError('network');
    // `context` is the response. Our functions answer `{ code, message }`.
    const response = (error as { context?: unknown }).context;
    const parsed = errorBodySchema.safeParse(
      response instanceof Response ? await response.json().catch(() => null) : null,
    );
    if (parsed.success) throw new AppError(parsed.data.code, parsed.data.message);
    throw appError('unknown');
  }
  if (!data) throw appError('unknown');
  return data;
}
