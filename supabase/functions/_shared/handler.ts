/** The frame of every function that needs a signed in user: CORS, token, and safe errors. */
import { AppError } from '../../../packages/core/src/contracts/errors.ts';
import { corsHeaders, errorResponse } from './http.ts';

export type SignedInDependencies = {
  origins: ReadonlySet<string>;
  store: {
    /** `null` when the token does not belong to a signed in user. */
    userId(token: string): Promise<string | null>;
  };
  log(entry: Record<string, unknown>): void;
};

/** `run` gets the user id from the token, never from the request. Its result is sent as JSON. */
export async function handleSignedIn(
  req: Request,
  name: string,
  deps: SignedInDependencies,
  run: (userId: string) => Promise<unknown>,
): Promise<Response> {
  const headers = corsHeaders(req, deps.origins);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    const token = /^Bearer (.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
    const userId = token ? await deps.store.userId(token) : null;
    if (!userId)
      throw new AppError(
        'not_signed_in',
        'Sesi masukmu sudah berakhir. Masuk lagi untuk melanjutkan.',
      );
    return Response.json(await run(userId), { headers });
  } catch (e) {
    // Only fixed fields are logged. An error object can carry the key or the request.
    // `AiError` carries `detail`, the only part of it that may be logged. It is not imported, so
    // that functions without AI do not bundle the AI SDK.
    if (e instanceof AppError && 'detail' in e)
      deps.log({ function: name, ...(e.detail as object) });
    if (e instanceof AppError) return errorResponse(e, headers);
    deps.log({ function: name, failure: e instanceof Error ? e.name : 'unknown' });
    return errorResponse(
      new AppError('unknown', 'Server sedang bermasalah. Tunggu sebentar, lalu coba lagi.'),
      headers,
    );
  }
}
