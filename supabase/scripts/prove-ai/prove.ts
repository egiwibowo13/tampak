/**
 * Proof 1.2 on the local Edge Runtime. Needs a running `pnpm supabase start`.
 *
 *   no argument  every provider against the fake server
 *   real         providers whose key is set in `TAMPAK_TEST_KEY_*`, against the real addresses
 *
 * `functions serve` takes over the stack's edge runtime container and removes it at the end.
 */
import { type Provider, providerSchema } from '../../functions/_shared/providers.ts';
import { type FakeServer, GOOD_ANSWER, type Scenario, startFakeServer } from './fake-server.ts';

const ROOT = new URL('../../..', import.meta.url).pathname;
const FUNCTIONS = 'http://127.0.0.1:54321/functions/v1';
const CONTAINER = 'supabase_edge_runtime_tampak';
const CPU_LIMIT_MS = 2_000;

const FAKE_KEYS: Record<Provider, string> = {
  anthropic: 'sk-ant-SECRET0',
  openai: 'sk-proj-SECRET0',
  gemini: 'AIzaSECRET0',
  deepseek: 'sk-SECRET0',
  glm_global: 'SECRET0.zai',
  glm_china: 'SECRET0.bigmodel',
  openrouter: 'sk-or-SECRET0',
};
const SCENARIOS: [Scenario, string][] = [
  ['wrong_key', 'key_rejected'],
  ['rate_limited', 'provider_failed'],
  ['not_json', 'invalid_ai_response'],
  ['wrong_schema', 'invalid_ai_response'],
  ['redirect', 'provider_failed'],
  ['slow', 'provider_failed'],
  ['slow_body', 'provider_failed'],
];

type Reply = {
  result?: unknown;
  tokens?: { input: number; output: number };
  code?: string;
  detail?: unknown;
  measure: { requestNumber: number; loadMs: number; callMs: number };
};

async function call(provider: Provider, content: Record<string, unknown>) {
  const start = performance.now();
  const response = await fetch(`${FUNCTIONS}/prove-${provider}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider, ...content }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Edge Runtime answered ${response.status}: ${text}`);
  return { reply: JSON.parse(text) as Reply, text, totalMs: performance.now() - start };
}

/** CPU of the whole container, so the number is an upper bound for one worker. */
async function containerCpuMs(): Promise<number> {
  const { stdout } = await new Deno.Command('docker', {
    args: ['exec', CONTAINER, 'cat', '/sys/fs/cgroup/cpu.stat'],
  }).output();
  return Number(new TextDecoder().decode(stdout).match(/usage_usec (\d+)/)?.[1]) / 1_000;
}

async function serve() {
  const proc = new Deno.Command('pnpm', {
    args: ['supabase', 'functions', 'serve', '--workdir', 'supabase/scripts/prove-ai'],
    cwd: ROOT,
    stdin: 'null',
    stdout: 'piped',
    stderr: 'piped',
  }).spawn();
  let log = '';
  const read = async (stream: ReadableStream<Uint8Array>) => {
    for await (const chunk of stream.pipeThrough(new TextDecoderStream())) log += chunk;
  };
  const readDone = Promise.all([read(proc.stdout), read(proc.stderr)]);
  const deadline = Date.now() + 90_000;
  while (!log.includes('Using supabase-edge-runtime')) {
    if (Date.now() > deadline) {
      proc.kill('SIGINT');
      throw new Error(`functions serve is not ready:\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return {
    log: () => log,
    close: async () => {
      proc.kill('SIGINT');
      await proc.status;
      await readDone;
    },
  };
}

const failures: string[] = [];
function expect(condition: boolean, note: string) {
  if (!condition) failures.push(note);
}

async function proveFake(server: FakeServer, log: () => string) {
  const origin = `http://host.docker.internal:${server.port}`;
  const allReplies: string[] = [];
  const table: Record<string, string | number>[] = [];

  for (const provider of providerSchema.options) {
    const apiKey = FAKE_KEYS[provider];
    const cpuStart = await containerCpuMs();
    const cold = await call(provider, { apiKey, fake: { origin, scenario: 'good' } });
    const cpu = (await containerCpuMs()) - cpuStart;
    const warm = await call(provider, { apiKey, fake: { origin, scenario: 'good' } });
    expect(cold.reply.measure.requestNumber === 1, `${provider}: worker is not cold`);
    for (const { reply } of [cold, warm]) {
      const same = JSON.stringify(reply.result) === JSON.stringify(GOOD_ANSWER);
      expect(same, `${provider}: wrong result ${JSON.stringify(reply)}`);
    }
    expect(cpu < CPU_LIMIT_MS, `${provider}: CPU ${cpu} ms is over the limit`);
    table.push({
      provider,
      'cold (ms)': Math.round(cold.totalMs),
      'module load (ms)': cold.reply.measure.loadMs,
      'cold CPU, upper bound (ms)': Math.round(cpu),
      'warm (ms)': Math.round(warm.totalMs),
    });

    for (const [scenario, code] of SCENARIOS) {
      const timeoutMs = scenario.startsWith('slow') ? 500 : undefined;
      const r = await call(provider, { apiKey, timeoutMs, fake: { origin, scenario } });
      expect(r.reply.code === code, `${provider} ${scenario}: ${r.text}`);
      allReplies.push(r.text);
    }
  }
  console.table(table);
  for (const [name, text] of [
    ['log', log()],
    ['replies', allReplies.join()],
  ] as const) {
    expect(!text.includes('SECRET0'), `key appears in ${name}`);
    expect(!text.includes('Rp 50.000'), `data appears in ${name}`);
  }
  expect(!log().includes('CPU time'), 'runtime warned about the CPU limit');
}

async function proveReal(log: () => string) {
  const used: string[] = [];
  for (const provider of providerSchema.options) {
    const apiKey = Deno.env.get(`TAMPAK_TEST_KEY_${provider.toUpperCase()}`)?.trim();
    if (!apiKey) {
      console.log(`${provider}: skipped, TAMPAK_TEST_KEY_${provider.toUpperCase()} is empty`);
      continue;
    }
    used.push(apiKey);
    for (const tier of ['fast', 'strong'] as const) {
      const { reply } = await call(provider, { apiKey, tier });
      const { result, tokens, code, detail, measure } = reply;
      expect(result !== undefined, `${provider} ${tier}: ${code} ${JSON.stringify(detail)}`);
      console.log(provider, tier, `${measure.callMs} ms`, { result, tokens, code, detail });
    }
    const broken = `${apiKey.slice(0, -6)}XXXXXX`;
    const { reply } = await call(provider, { apiKey: broken });
    expect(reply.code === 'key_rejected', `${provider} broken key: ${JSON.stringify(reply)}`);
    console.log(provider, 'broken key', reply.code, reply.detail);
  }
  expect(used.length > 0, 'no key was set');
  expect(!used.some((k) => log().includes(k)), 'key appears in the log');
}

const real = Deno.args[0] === 'real';
// The container reaches this machine through host.docker.internal, so 127.0.0.1 is not enough.
const server = real ? null : startFakeServer('0.0.0.0');
const service = await serve();
try {
  if (server) await proveFake(server, service.log);
  else await proveReal(service.log);
} finally {
  await service.close();
  await server?.close();
}
if (failures.length > 0) {
  console.error(`FAILED:\n${failures.join('\n')}`);
  Deno.exit(1);
}
console.log('PASSED');
