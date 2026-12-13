import { AiError } from '../_shared/ai-errors.ts';
import { decryptSecret, readKeyring } from '../_shared/crypto.ts';
import { readOrigins } from '../_shared/http.ts';
import { monthStart } from '../_shared/limits.ts';
import { assertEquals } from '../_shared/test-utils.ts';
import { type Dependencies, handle, type KeyInfo, type SavedKey } from './handler.ts';

const KEY = 'sk-ant-api03-SECRET0anthropic';
const NOW = new Date('2026-12-13T10:00:00Z');
const keyring = await readKeyring({ TAMPAK_KEK_V1: btoa('1'.repeat(32)) });

function setup(options: { monthly?: number; fail?: AiError } = {}) {
  const keys = new Map<string, SavedKey & KeyInfo>();
  const calls: { user: string; at: Date }[] = [];
  const logs: unknown[] = [];
  let tests = 0;
  const info = ({ provider, last_four, updated_at }: KeyInfo) => ({
    provider,
    last_four,
    updated_at,
  });
  const deps: Dependencies = {
    keyring,
    origins: readOrigins('https://app.example.com'),
    now: () => NOW,
    log: (entry) => logs.push(entry),
    testKey() {
      tests++;
      return options.fail ? Promise.reject(options.fail) : Promise.resolve();
    },
    store: {
      userId: (token) => Promise.resolve(token.startsWith('token-') ? token.slice(6) : null),
      readKey: (u) => Promise.resolve(keys.has(u) ? info(keys.get(u) as KeyInfo) : null),
      saveKey(u, key) {
        const row = { ...key, updated_at: NOW.toISOString() };
        keys.set(u, row);
        return Promise.resolve(info(row));
      },
      deleteKey(u) {
        keys.delete(u);
        return Promise.resolve();
      },
      countCalls: (u, since) =>
        Promise.resolve(calls.filter((c) => c.user === u && c.at >= since).length),
      monthlyLimit: () => Promise.resolve(options.monthly ?? null),
      recordCall(user) {
        calls.push({ user, at: NOW });
        return Promise.resolve(String(calls.length));
      },
    },
  };
  const send = async (method: string, body?: unknown, user: string | null = 'a') => {
    const res = await handle(
      new Request('http://localhost/ai-key', {
        method,
        headers: user ? { authorization: `Bearer token-${user}` } : {},
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      deps,
    );
    return { status: res.status, body: await res.json() };
  };
  return { deps, keys, calls, logs, send, tests: () => tests };
}

Deno.test('save, read, delete: only the last four characters come back', async () => {
  const { send, keys } = setup();
  assertEquals((await send('GET')).body, { connected: false });
  const saved = await send('POST', { api_key: `  ${KEY} ` });
  assertEquals(saved.body, {
    connected: true,
    provider: 'anthropic',
    last_four: 'opic',
    updated_at: NOW.toISOString(),
  });
  assertEquals((await send('GET')).body, saved.body);
  assertEquals((await send('GET', undefined, 'b')).body, { connected: false });
  const row = keys.get('a') as SavedKey;
  assertEquals(JSON.stringify(row).includes('SECRET'), false, 'stored encrypted');
  assertEquals(await decryptSecret(keyring, row, 'a'), KEY);
  assertEquals((await send('DELETE')).body, { connected: false });
  assertEquals(keys.size, 0);
});

Deno.test('without a valid token nothing happens', async () => {
  const { send, tests } = setup();
  for (const method of ['GET', 'POST', 'DELETE']) {
    const res = await send(method, method === 'POST' ? { api_key: KEY } : undefined, null);
    assertEquals([res.status, res.body.code], [401, 'not_signed_in']);
  }
  assertEquals(tests(), 0);
});

Deno.test('an ambiguous or bad key is not sent anywhere and not counted', async () => {
  const { send, tests, calls } = setup();
  for (const body of [
    { api_key: 'sk-SECRET0ambiguous' },
    { api_key: 'unknownformat123' },
    { api_key: KEY, provider: 'openai' },
    { api_key: 'short' },
    { api_key: KEY, user_id: 'b' },
    { api_key: 'x'.repeat(5000) },
    'text',
  ]) {
    const res = await send('POST', body);
    assertEquals(res.status === 400 || res.status === 422, true, JSON.stringify(body));
  }
  assertEquals([tests(), calls.length], [0, 0]);
  assertEquals((await send('POST', { api_key: 'sk-SECRET0x', provider: 'deepseek' })).status, 200);
});

Deno.test('a rejected key is not saved, and nothing secret is logged', async () => {
  const fail = new AiError({ provider: 'anthropic', reason: 'key_rejected', status: 401 });
  const { send, keys, logs, calls } = setup({ fail });
  const res = await send('POST', { api_key: KEY });
  assertEquals([res.status, res.body.code], [422, 'key_rejected']);
  assertEquals([keys.size, calls.length], [0, 1]);
  assertEquals(logs, [
    { function: 'ai-key', provider: 'anthropic', reason: 'key_rejected', status: 401 },
  ]);
});

Deno.test('an unreadable answer still saves the key', async () => {
  const fail = new AiError({ provider: 'anthropic', reason: 'invalid_response', status: null });
  assertEquals((await setup({ fail }).send('POST', { api_key: KEY })).status, 200);
});

Deno.test('the 61st call within an hour is refused, also when sent at the same moment', async () => {
  const { send, calls, tests } = setup();
  for (let i = 0; i < 60; i++) calls.push({ user: 'a', at: NOW });
  const res = await send('POST', { api_key: KEY });
  assertEquals([res.status, res.body.code, calls.length], [429, 'ai_limit_reached', 60]);

  calls.length = 55;
  const results = await Promise.all(
    Array.from({ length: 20 }, () => send('POST', { api_key: KEY })),
  );
  assertEquals(tests() <= 5, true, 'at most five more reach the provider');
  assertEquals(results.filter((r) => r.status === 200).length, tests());
});

Deno.test('the monthly limit applies, and the month follows WIB', async () => {
  const { send } = setup({ monthly: 1 });
  assertEquals((await send('POST', { api_key: KEY })).status, 200);
  assertEquals((await send('POST', { api_key: KEY })).status, 429);
  assertEquals(
    monthStart(new Date('2026-11-30T18:00:00Z')).toISOString(),
    '2026-11-30T17:00:00.000Z',
  );
});

Deno.test('CORS only for the app origin', async () => {
  const { deps } = setup();
  for (const [origin, expected] of [
    ['https://app.example.com', 'https://app.example.com'],
    ['https://evil.example.com', null],
    ['http://localhost:5173', null],
  ]) {
    const res = await handle(
      new Request('http://localhost/ai-key', {
        method: 'OPTIONS',
        headers: { origin: origin as string },
      }),
      deps,
    );
    assertEquals(res.headers.get('access-control-allow-origin'), expected);
  }
});

Deno.test('an OpenRouter key is tested under the same data rule as the AI features', async () => {
  const { deps, send } = setup();
  let options: unknown;
  deps.testKey = (ready) => {
    options = ready.providerOptions;
    return Promise.resolve();
  };
  assertEquals((await send('POST', { api_key: 'sk-or-v1-SECRET0openrouter' })).status, 200);
  assertEquals(options, {
    openrouter: { provider: { require_parameters: true, data_collection: 'deny' } },
  });
});
