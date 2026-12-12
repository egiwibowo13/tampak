/** `ai-key`: status (GET), test and save (POST), delete (DELETE). The key never goes back out. */
import { z } from 'zod';
import { AppError } from '../../../packages/core/src/contracts/errors.ts';
import { AiError } from '../_shared/ai-errors.ts';
import { type EncryptedSecret, encryptSecret, type Keyring } from '../_shared/crypto.ts';
import { corsHeaders, errorResponse, readJson } from '../_shared/http.ts';
import { reserveCall, type UsageStore } from '../_shared/limits.ts';
import { createModel, guessProvider, type Provider, providerSchema } from '../_shared/providers.ts';

const MAX_BODY_BYTES = 4096;

export type SavedKey = EncryptedSecret & { provider: Provider; last_four: string };
export type KeyInfo = { provider: Provider; last_four: string; updated_at: string };

export type KeyStore = UsageStore & {
  /** `null` when the token does not belong to a signed in user. */
  userId(token: string): Promise<string | null>;
  readKey(userId: string): Promise<KeyInfo | null>;
  saveKey(userId: string, key: SavedKey): Promise<KeyInfo>;
  deleteKey(userId: string): Promise<void>;
};

export type Dependencies = {
  store: KeyStore;
  keyring: Keyring;
  origins: ReadonlySet<string>;
  /** Sends one tiny request to the provider. Throws `AiError`. */
  testKey(ready: ReturnType<typeof createModel>): Promise<void>;
  log(entry: Record<string, unknown>): void;
  now?: () => Date;
};

const bodySchema = z.strictObject({
  api_key: z.string().trim().max(512),
  provider: providerSchema.optional(),
});

const status = (info: KeyInfo | null) =>
  info ? { connected: true, ...info } : { connected: false };

function chooseProvider(apiKey: string, chosen: Provider | undefined): Provider {
  if (chosen) return chosen;
  const guesses = guessProvider(apiKey);
  // An `sk-` key can belong to two providers. It is never tried on both (K3).
  if (guesses.length === 1) return guesses[0] as Provider;
  throw new AppError(
    'invalid_request',
    'Penyedia key ini belum bisa dikenali. Pilih penyedianya, lalu simpan lagi.',
  );
}

async function save(req: Request, userId: string, deps: Dependencies): Promise<KeyInfo> {
  const body = bodySchema.safeParse(await readJson(req, MAX_BODY_BYTES));
  if (!body.success)
    throw new AppError('invalid_request', 'Isi API key tidak lengkap. Tempel ulang key.');
  const { api_key } = body.data;
  const provider = chooseProvider(api_key, body.data.provider);
  // Rejects a malformed key before anything is counted or sent.
  const ready = createModel({ provider, apiKey: api_key });

  await reserveCall(deps.store, userId, 'key-test', provider, deps.now?.() ?? new Date());
  try {
    await deps.testKey(ready);
  } catch (e) {
    // An unreadable answer still means the provider accepted the key.
    if (!(e instanceof AiError && e.detail.reason === 'invalid_response')) throw e;
  }
  return deps.store.saveKey(userId, {
    provider,
    last_four: api_key.slice(-4),
    ...(await encryptSecret(deps.keyring, api_key, userId)),
  });
}

export async function handle(req: Request, deps: Dependencies): Promise<Response> {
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

    switch (req.method) {
      case 'GET':
        return Response.json(status(await deps.store.readKey(userId)), { headers });
      case 'POST':
        return Response.json(status(await save(req, userId, deps)), { headers });
      case 'DELETE':
        await deps.store.deleteKey(userId);
        return Response.json(status(null), { headers });
      default:
        throw new AppError('invalid_request', 'Permintaan ini tidak didukung.');
    }
  } catch (e) {
    // Only fixed fields are logged. An error object can carry the key or the request.
    if (e instanceof AiError) deps.log({ function: 'ai-key', ...e.detail });
    if (e instanceof AppError) return errorResponse(e, headers);
    deps.log({ function: 'ai-key', failure: e instanceof Error ? e.name : 'unknown' });
    return errorResponse(
      new AppError('unknown', 'Server sedang bermasalah. Tunggu sebentar, lalu coba lagi.'),
      headers,
    );
  }
}
