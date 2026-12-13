/** CORS, errors, and body reading shared by the functions that the app calls. */
import { AppError, type ErrorCode } from '../../../packages/core/src/contracts/errors.ts';

/** Local dev, preview, and Pages dev servers. Production must set `TAMPAK_APP_ORIGINS`. */
const LOCAL_ORIGINS = ['http://localhost:5173', 'http://localhost:4173', 'http://localhost:8788'];

export function readOrigins(value: string | undefined): ReadonlySet<string> {
  const origins = (value ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return new Set(origins.length > 0 ? origins : LOCAL_ORIGINS);
}

export function corsHeaders(req: Request, origins: ReadonlySet<string>): Record<string, string> {
  const origin = req.headers.get('origin');
  return {
    vary: 'origin',
    'cache-control': 'no-store',
    ...(origin && origins.has(origin)
      ? {
          'access-control-allow-origin': origin,
          'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
          'access-control-allow-methods': 'GET, POST, DELETE',
        }
      : {}),
  };
}

const STATUS: Partial<Record<ErrorCode, number>> = {
  not_signed_in: 401,
  invalid_request: 400,
  not_found: 404,
  ai_limit_reached: 429,
  key_missing: 422,
  key_rejected: 422,
  provider_failed: 502,
  invalid_ai_response: 502,
};

export function errorResponse(e: AppError, headers: Record<string, string>): Response {
  return Response.json(
    { code: e.code, message: e.message },
    { status: STATUS[e.code] ?? 500, headers },
  );
}

/** JSON body of at most `maxBytes`. Stops reading as soon as the limit is passed. */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const invalid = () =>
    new AppError('invalid_request', 'Permintaan ini tidak bisa dibaca. Muat ulang halaman.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of req.body ?? []) {
    size += chunk.length;
    if (size > maxBytes) throw invalid();
    chunks.push(chunk);
  }
  try {
    return JSON.parse(await new Blob(chunks as BlobPart[]).text());
  } catch {
    throw invalid();
  }
}
