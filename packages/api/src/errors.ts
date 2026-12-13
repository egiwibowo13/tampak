import { AppError, type ErrorCode } from '@tampak/core';
import type { TampakClient } from './client.ts';

const MESSAGES = {
  network: 'Koneksi terputus. Periksa internetmu, lalu coba lagi.',
  not_signed_in: 'Sesi masukmu sudah berakhir. Masuk lagi untuk melanjutkan.',
  quota_exceeded: 'Ruang penyimpananmu penuh. Hapus dashboard yang tidak dipakai, lalu coba lagi.',
  file_too_large:
    'Data dari file ini lebih dari 10 MB. Hapus sheet atau kolom yang tidak dipakai, lalu upload lagi.',
  version_conflict: 'Data ini sudah diubah dari tab lain. Muat ulang halaman, lalu coba lagi.',
  not_found: 'Data ini tidak ditemukan. Mungkin sudah dihapus.',
  invalid_request: 'Ada isian yang tidak bisa disimpan. Periksa lagi, lalu coba simpan ulang.',
  unknown: 'Server sedang bermasalah. Tunggu sebentar, lalu coba lagi.',
} satisfies Partial<Record<ErrorCode, string>>;

export function appError(code: keyof typeof MESSAGES, message: string = MESSAGES[code]): AppError {
  return new AppError(code, message);
}

/** `TP...` comes from Tampak migrations, `PGRST...` from PostgREST, the rest is SQLSTATE. */
export function databaseError(code: string | undefined, status: number): AppError {
  if (status === 0) return appError('network');
  if (status === 401 || code?.startsWith('PGRST30')) return appError('not_signed_in');
  if (code === 'TP001') return appError('quota_exceeded');
  if (code === 'TP002')
    return appError(
      'invalid_request',
      'Data file ini belum tersimpan lengkap. Upload lagi dari awal.',
    );
  // Constraint violations (23) and values that cannot be read (22).
  if (code === 'TP003') return appError('version_conflict');
  if (code?.startsWith('23') || code?.startsWith('22')) return appError('invalid_request');
  return appError('unknown');
}

/** Storage answers HTTP 400 for many things, so the `statusCode` in the body is used. */
export function storageError(e: {
  status?: number | undefined;
  statusCode?: string | undefined;
}): AppError {
  const status = Number(e.statusCode) || e.status;
  if (status === undefined) return appError('network');
  if (status === 401) return appError('not_signed_in');
  if (status === 404) return appError('not_found');
  if (status === 409) return appError('version_conflict');
  if (status === 413) return appError('file_too_large');
  // Can mean quota, a wrong path, or a sheet that was just deleted.
  if (status === 403)
    return appError(
      'invalid_request',
      'Data ini tidak bisa disimpan. Muat ulang halaman, lalu coba lagi.',
    );
  return appError('unknown');
}

type Response<T> = {
  data: T;
  error: { code?: string } | null;
  status: number;
};

/** The body of a PostgREST response, or an `AppError` without the raw server message. */
export function unwrap<T>(response: Response<T>): NonNullable<T> {
  if (response.error || response.data === null || response.data === undefined)
    throw databaseError(response.error?.code, response.status);
  return response.data;
}

/** For requests whose body is not used. */
export function ensureOk(response: Response<unknown>): void {
  if (response.error) throw databaseError(response.error.code, response.status);
}

/** Read from the session in the browser. The server still uses the JWT, this only builds paths. */
export async function currentUserId(client: TampakClient): Promise<string> {
  const { data, error } = await client.auth.getSession();
  if (error?.name === 'AuthRetryableFetchError') throw appError('network');
  if (!data.session) throw appError('not_signed_in');
  return data.session.user.id;
}
