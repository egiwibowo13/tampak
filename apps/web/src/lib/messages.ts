import { readAppError } from '@tampak/core';

/** `AppError` messages are ready to show, also after they crossed a worker. Others are not. */
export const errorMessage = (e: unknown): string =>
  readAppError(e)?.message ?? 'Ada yang tidak beres. Muat ulang halaman, lalu coba lagi.';
