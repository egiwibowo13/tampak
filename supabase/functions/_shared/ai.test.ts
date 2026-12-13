import process from 'node:process';
import { z } from 'zod';
import { errorBodySchema } from '../../../packages/core/src/contracts/errors.ts';
import {
  FAKE_TOKENS,
  fetchToFake,
  GOOD_ANSWER,
  type Scenario,
  startFakeServer,
} from '../../scripts/prove-ai/fake-server.ts';
import { requestStructured } from './ai.ts';
import { AiError, type AiFailureReason } from './ai-errors.ts';
import { createModel, guessProvider, MODELS, type Provider, providerSchema } from './providers.ts';
import { assertEquals, assertRejects } from './test-utils.ts';

const ALL = providerSchema.options;
const KEY: Record<Provider, string> = {
  anthropic: 'sk-ant-api03-SECRET0anthropic',
  openai: 'sk-proj-SECRET0openai',
  gemini: 'AIzaSECRET0gemini',
  deepseek: 'sk-SECRET0deepseek',
  glm_global: 'SECRET0zai.abcdef',
  glm_china: 'SECRET0bigmodel.abcdef',
  openrouter: 'sk-or-v1-SECRET0openrouter',
};
const DATA = 'DATACONTENT Tgl;Total;12/12/2026;50000';

const schema = z.strictObject({
  columns: z
    .array(
      z.strictObject({
        name: z.string().min(1).max(200),
        type: z.enum(['text', 'number', 'rupiah', 'percent', 'date']),
        role: z.enum(['time', 'category', 'value', 'key', 'ignore']),
        display_name: z.string().nullable(),
      }),
    )
    .max(200),
});

async function run(
  provider: Provider,
  scenario: Scenario,
  timeoutMs?: number,
  tier?: 'fast' | 'strong',
) {
  const server = startFakeServer();
  try {
    const ready = createModel(
      { provider, apiKey: KEY[provider], tier },
      fetchToFake(`http://127.0.0.1:${server.port}`, scenario),
    );
    const promise = requestStructured({
      ready,
      schema,
      instructions: 'INSTRUCTIONCONTENT',
      data: DATA,
      timeoutMs,
    });
    const outcome = await promise.then(
      (value) => ({ value, error: null }),
      (error: unknown) => ({ value: null, error }),
    );
    return { ...outcome, recorded: server.recorded };
  } finally {
    await server.close();
  }
}

/** Captures every way out to the log, including Node process warnings. */
async function captureLog<T>(fn: () => Promise<T>): Promise<{ result: T; log: string }> {
  const lines: string[] = [];
  const original = { ...console };
  const originalWarning = process.emitWarning;
  process.emitWarning = (content: string | Error) => {
    lines.push(String(content));
  };
  for (const k of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) {
    console[k] = (...content: unknown[]) => {
      lines.push(
        content.map((i) => (typeof i === 'string' ? i : Deno.inspect(i, { depth: 20 }))).join(),
      );
    };
  }
  try {
    return { result: await fn(), log: lines.join('\n') };
  } finally {
    Object.assign(console, original);
    process.emitWarning = originalWarning;
  }
}

for (const provider of ALL) {
  Deno.test(`${provider}: structured output is validated and tokens are counted`, async () => {
    const { value, error, recorded } = await run(provider, 'good');
    assertEquals(error, null);
    assertEquals(value, { result: GOOD_ANSWER, tokens: FAKE_TOKENS });
    assertEquals(recorded.length, 1);
    const text = `${recorded[0]?.path} ${recorded[0]?.text}`;
    assertEquals(text.includes(MODELS[provider].fast), true, 'fast model is used');
    assertEquals(text.includes(KEY[provider]), false, 'key is not in the address or body');
  });

  Deno.test(`${provider}: strong model is used when asked`, async () => {
    const { value, recorded } = await run(provider, 'good', undefined, 'strong');
    assertEquals(value?.result, GOOD_ANSWER);
    const text = `${recorded[0]?.path} ${recorded[0]?.text}`;
    assertEquals(text.includes(MODELS[provider].strong), true);
  });

  Deno.test(`${provider}: a wrong answer is retried once, then succeeds, tokens are summed`, async () => {
    const { value, recorded } = await run(provider, 'wrong_then_good');
    assertEquals(value?.result, GOOD_ANSWER);
    assertEquals(value?.tokens, { input: FAKE_TOKENS.input * 2, output: FAKE_TOKENS.output * 2 });
    assertEquals(recorded.length, 2);
  });

  const CASES: [Scenario, AiFailureReason, number][] = [
    ['wrong_key', 'key_rejected', 1],
    [
      'access_denied',
      provider === 'anthropic' || provider === 'gemini' ? 'key_rejected' : 'access_denied',
      1,
    ],
    ['rate_limited', 'rate_limited', 1],
    ['balance_exhausted', 'balance_exhausted', 1],
    ['error_500', 'other', 1],
    ['html_body', 'other', 1],
    ['redirect', 'address_rejected', 1],
    ['not_json', 'invalid_response', 2],
    ['wrong_schema', 'invalid_response', 2],
    ['empty', 'invalid_response', 2],
    ['truncated', 'invalid_response', 1],
    ['slow', 'timeout', 1],
    ['slow_body', 'timeout', 1],
  ];
  for (const [scenario, reason, calls] of CASES) {
    Deno.test(`${provider}: ${scenario} becomes ${reason} without leaking`, async () => {
      const slow = scenario.startsWith('slow');
      const start = performance.now();
      const { result, log } = await captureLog(() =>
        run(provider, scenario, slow ? 300 : undefined),
      );
      const { error, recorded } = result;
      if (!(error instanceof AiError)) throw new Error('must be AiError');
      assertEquals(error.detail.reason, reason);
      assertEquals(recorded.length, calls, 'number of calls');
      if (slow) assertEquals(performance.now() - start < 2_000, true, 'stops on time');

      const code =
        reason === 'key_rejected'
          ? 'key_rejected'
          : reason === 'invalid_response'
            ? 'invalid_ai_response'
            : 'provider_failed';
      assertEquals(errorBodySchema.parse({ code: error.code, message: error.message }).code, code);

      // The fake server echoes the key and the request content in error bodies and headers.
      const output = [Deno.inspect(error, { depth: 20, showHidden: true }), error.stack, log];
      for (const text of output) {
        for (const secret of ['SECRET0', 'DATACONTENT', 'INSTRUCTIONCONTENT']) {
          assertEquals(text?.includes(secret), false, `${secret} leaked`);
        }
      }
      assertEquals(error.cause, undefined);
    });
  }
}

Deno.test('nothing is printed to the log on success', async () => {
  for (const provider of ALL) {
    const { log } = await captureLog(() => run(provider, 'good'));
    assertEquals(log, '', provider);
  }
});

Deno.test('the address cannot be redirected through SDK environment variables', async () => {
  for (const name of ['OPENAI_BASE_URL', 'ANTHROPIC_BASE_URL'])
    Deno.env.set(name, 'https://evil.com');
  try {
    for (const provider of ['openai', 'anthropic'] as const) {
      const { value } = await run(provider, 'good');
      assertEquals(value?.result, GOOD_ANSWER);
    }
  } finally {
    for (const name of ['OPENAI_BASE_URL', 'ANTHROPIC_BASE_URL']) Deno.env.delete(name);
  }
});

Deno.test('the address guard stays active when baseFetch is replaced', async () => {
  Deno.env.set('AI_ALLOWED_HOSTS', 'openrouter.ai');
  try {
    const { error, recorded } = await run('openai', 'good');
    assertEquals((error as AiError).detail?.reason, 'address_rejected');
    assertEquals(recorded.length, 0);
  } finally {
    Deno.env.delete('AI_ALLOWED_HOSTS');
  }
});

Deno.test('K3: an sk- key with no other marker is never chosen for the user', () => {
  assertEquals(guessProvider('sk-abcdef123456'), ['openai', 'deepseek']);
  for (const provider of ALL) {
    const guesses = guessProvider(KEY[provider]);
    assertEquals(guesses.length === 0 || guesses.includes(provider), true, provider);
  }
});

Deno.test('a key that belongs to another provider is rejected before sending', async () => {
  for (const provider of ALL) {
    for (const other of ALL) {
      if (provider === other || guessProvider(KEY[other]).length !== 1) continue;
      const error = await assertRejects(
        async () => createModel({ provider, apiKey: KEY[other] }),
        Error,
      );
      assertEquals(error.name, 'AppError:key_rejected', `${other} to ${provider}`);
      assertEquals(Deno.inspect(error).includes('SECRET0'), false);
    }
  }
});

Deno.test('a key that is unsafe in a header is rejected without showing its content', async () => {
  for (const apiKey of ['', 'short', 'SECRET0\r\nx-evil: 1', 'SECRET0 space', 'S'.repeat(600)]) {
    const error = await assertRejects(
      async () => createModel({ provider: 'glm_global', apiKey }),
      Error,
    );
    assertEquals(error.name, 'AppError:key_rejected');
    assertEquals(Deno.inspect(error).includes('SECRET0'), false);
  }
});

Deno.test('package versions match in every deno.json, and zod matches the workspace', async () => {
  const read = async (u: string) =>
    JSON.parse(await Deno.readTextFile(new URL(u, import.meta.url)));
  const reference = (await read('./deno.json')).imports as Record<string, string>;
  const core = await read('../../../packages/core/package.json');
  assertEquals(reference.zod, `npm:zod@${core.dependencies.zod}`);

  const files = ['../../scripts/prove-ai/supabase/functions/prove-ai/deno.json'];
  for await (const f of Deno.readDir(new URL('..', import.meta.url))) {
    if (f.isDirectory && !f.name.startsWith('_')) files.push(`../${f.name}/deno.json`);
  }
  for (const file of files) {
    for (const [name, version] of Object.entries((await read(file)).imports as typeof reference)) {
      if (!version.startsWith('npm:')) continue;
      assertEquals(
        /@\d+\.\d+\.\d+$/.test(version),
        true,
        `${file} ${name} must be an exact version`,
      );
      if (reference[name]) assertEquals(version, reference[name], `${file} ${name}`);
    }
  }
});
