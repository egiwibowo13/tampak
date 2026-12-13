import { decryptSecret, encryptSecret, readKeyring } from '../_shared/crypto.ts';
import { readOrigins } from '../_shared/http.ts';
import { assertEquals } from '../_shared/test-utils.ts';
import { type Dependencies, handle, type StoredKey } from './handler.ts';

const KEY = 'sk-SECRET0deepseek';
const NOW = new Date('2026-12-13T10:00:00Z');
const keyring = await readKeyring({ TAMPAK_KEK_V1: btoa('1'.repeat(32)) });

const COLUMNS = [
  { id: 'c_a', name: 'Tgl' },
  { id: 'c_b', name: 'Nilai' },
];
const BODY = { columns: COLUMNS, rows: [['12/12/2026', 50000]] };
const ANSWER = [
  { id: 'c_b', type: 'rupiah', role: 'value', display_name: ' Total ' },
  { id: 'c_a', type: 'date', role: 'time', display_name: 'Tanggal' },
];

type Options = {
  provider?: StoredKey['provider'];
  /** Columns in each answer of the provider, in order. The last one repeats. */
  answers?: unknown[][];
  status?: number;
  noKey?: boolean;
  monthly?: number;
  tokensFail?: boolean;
};

async function setup(options: Options = {}) {
  const provider = options.provider ?? 'deepseek';
  const apiKey = provider === 'openrouter' ? 'sk-or-v1-SECRET0openrouter' : KEY;
  const stored: StoredKey = { provider, ...(await encryptSecret(keyring, apiKey, 'a')) };
  const calls: { user: string; feature: string; tokens: number[] }[] = [];
  const logs: unknown[] = [];
  const sent: { url: string; body: string }[] = [];
  const answers = [...(options.answers ?? [ANSWER])];
  const deps: Dependencies = {
    keyring,
    origins: readOrigins('https://app.example.com'),
    now: () => NOW,
    log: (entry) => logs.push(entry),
    baseFetch(url, init) {
      sent.push({ url, body: String(init.body) });
      if (options.status)
        return Promise.resolve(
          Response.json({ error: { message: `no ${apiKey}` } }, { status: options.status }),
        );
      const columns = answers.length > 1 ? answers.shift() : answers[0];
      return Promise.resolve(
        Response.json({
          id: '1',
          object: 'chat.completion',
          created: 1,
          model: 'm',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: JSON.stringify({ columns }) },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
        }),
      );
    },
    store: {
      userId: (token) => Promise.resolve(token.startsWith('token-') ? token.slice(6) : null),
      // Only A has a key, so B shows that nothing of A is used.
      readSecret: (u) => Promise.resolve(u === 'a' && !options.noKey ? stored : null),
      recordTokens(user, callId, input, output) {
        const call = calls[Number(callId)];
        if (options.tokensFail || call?.user !== user) return Promise.reject(new Error('x'));
        call.tokens = [input, output];
        return Promise.resolve();
      },
      countCalls: (u, since) =>
        Promise.resolve(calls.filter((c) => c.user === u && NOW >= since).length),
      monthlyLimit: () => Promise.resolve(options.monthly ?? null),
      recordCall(user, feature) {
        calls.push({ user, feature, tokens: [0, 0] });
        return Promise.resolve(String(calls.length - 1));
      },
    },
  };
  const send = async (
    body: unknown = BODY,
    user: string | null = 'a',
    path = '/ai/suggest-structure',
    method = 'POST',
  ) => {
    const res = await handle(
      new Request(`http://localhost${path}`, {
        method,
        headers: user ? { authorization: `Bearer token-${user}` } : {},
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      }),
      deps,
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls, logs, sent, stored };
}

Deno.test('suggestions come back in the order sent, and tokens are recorded', async () => {
  const { send, calls, sent, stored } = await setup();
  const res = await send();
  assertEquals(res.status, 200);
  assertEquals(res.body.columns, [
    { id: 'c_a', type: 'date', role: 'time', display_name: 'Tanggal' },
    { id: 'c_b', type: 'rupiah', role: 'value', display_name: 'Total' },
  ]);
  assertEquals(calls, [{ user: 'a', feature: 'suggest-structure', tokens: [100, 20] }]);
  assertEquals(sent.length, 1);
  assertEquals(sent[0]?.body.includes('SECRET'), false, 'key not in the body');
  assertEquals(await decryptSecret(keyring, stored, 'a'), KEY);
});

Deno.test('the provider gets the names and shortened sample rows, nothing else', async () => {
  const { send, sent } = await setup();
  await send({ columns: COLUMNS, rows: [['x'.repeat(5000), true], [null]] });
  const request = JSON.parse(sent[0]?.body as string);
  const user = request.messages.find((m: { role: string }) => m.role === 'user');
  const content = typeof user.content === 'string' ? user.content : user.content[0].text;
  assertEquals(JSON.parse(content), { columns: COLUMNS, rows: [['x'.repeat(100), true], [null]] });
});

Deno.test('without a valid token or an own key nothing is sent', async () => {
  const { send, sent, calls } = await setup();
  assertEquals((await send(BODY, null)).status, 401);
  const other = await send(BODY, 'b');
  assertEquals([other.status, other.body.code], [422, 'key_missing']);
  assertEquals([sent.length, calls.length], [0, 0]);
});

Deno.test('forged bodies and other routes are refused before anything is sent', async () => {
  const { send, sent, calls } = await setup();
  const row = ['a', 'b'];
  for (const body of [
    { ...BODY, user_id: 'b' },
    { ...BODY, sheet_name: 'Gaji' },
    { columns: COLUMNS, rows: Array.from({ length: 21 }, () => row) },
    { columns: COLUMNS, rows: [['a', 'b', 'c']] },
    { columns: [], rows: [] },
    { columns: [COLUMNS[0], COLUMNS[0]], rows: [] },
    { columns: [{ id: 'x', name: 'y' }], rows: [] },
    { columns: COLUMNS, rows: [[{ deep: 1 }]] },
    { columns: COLUMNS, rows: [], extra: 'x'.repeat(600_000) },
  ]) {
    assertEquals((await send(body)).status, 400, JSON.stringify(body).slice(0, 80));
  }
  const wide = Array.from({ length: 201 }, (_, i) => ({ id: `c_${i}`, name: 'x' }));
  const tooWide = await send({ columns: wide, rows: [] });
  assertEquals([tooWide.status, tooWide.body.message.includes('200 kolom')], [400, true]);
  assertEquals((await send(BODY, 'a', '/ai/summarize')).status, 400);
  assertEquals((await send(BODY, 'a', '/ai/suggest-structure', 'GET')).status, 400);
  assertEquals([sent.length, calls.length], [0, 0]);
});

Deno.test('an answer that adds, drops, or repeats a column is retried once, then fails', async () => {
  for (const wrong of [
    [ANSWER[0]],
    [ANSWER[0], ANSWER[0]],
    [...ANSWER, { ...ANSWER[0], id: 'c_z' }],
    [ANSWER[0], { ...ANSWER[1], display_name: ' ' }],
    [ANSWER[0], { ...ANSWER[1], type: 'sql' }],
  ]) {
    const bad = await setup({ answers: [wrong as unknown[]] });
    const res = await bad.send();
    assertEquals([res.status, res.body.code, bad.sent.length], [502, 'invalid_ai_response', 2]);
    const then = await setup({ answers: [wrong as unknown[], ANSWER] });
    assertEquals([(await then.send()).status, then.calls[0]?.tokens], [200, [200, 40]]);
  }
});

Deno.test('a provider error reaches neither the browser nor the log raw', async () => {
  const { send, logs, calls } = await setup({ status: 401 });
  const res = await send();
  assertEquals([res.status, res.body.code, calls.length], [422, 'key_rejected', 1]);
  assertEquals(JSON.stringify([res.body, logs]).includes('SECRET'), false);
  assertEquals(logs, [
    { function: 'ai', provider: 'deepseek', reason: 'key_rejected', status: 401 },
  ]);
});

Deno.test('the hourly and monthly limits stop the call before the provider', async () => {
  const hourly = await setup();
  for (let i = 0; i < 60; i++)
    hourly.calls.push({ user: 'a', feature: 'key-test', tokens: [0, 0] });
  const res = await hourly.send();
  assertEquals([res.status, res.body.code, hourly.sent.length], [429, 'ai_limit_reached', 0]);

  const monthly = await setup({ monthly: 1 });
  assertEquals((await monthly.send()).status, 200);
  assertEquals([(await monthly.send()).status, monthly.sent.length], [429, 1]);
});

Deno.test('a failed token count keeps the answer', async () => {
  const { send, logs } = await setup({ tokensFail: true });
  assertEquals((await send()).status, 200);
  assertEquals(logs, [{ function: 'ai', failure: 'tokens_not_recorded' }]);
});

Deno.test('OpenRouter is asked for providers that do not collect data', async () => {
  const { send, sent } = await setup({ provider: 'openrouter' });
  assertEquals((await send()).status, 200);
  assertEquals(JSON.parse(sent[0]?.body as string).provider, {
    require_parameters: true,
    data_collection: 'deny',
  });
});
