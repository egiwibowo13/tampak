/**
 * Fake server for every AI provider. Request and answer shapes follow the official documentation
 * as of 12 December 2026. A request the real provider would not accept gets 422 or 404, so that
 * a wrong shape shows up here.
 *
 * Error bodies deliberately echo the key and the request content, to test for leaks.
 */
import type { BaseFetch } from '../../functions/_shared/safe-fetch.ts';

export type Scenario =
  | 'good'
  | 'wrong_key'
  | 'access_denied'
  | 'rate_limited'
  | 'balance_exhausted'
  | 'not_json'
  | 'wrong_schema'
  | 'wrong_then_good'
  | 'empty'
  | 'truncated'
  | 'html_body'
  | 'error_500'
  | 'redirect'
  | 'slow'
  | 'slow_body';

export const GOOD_ANSWER = {
  columns: [
    { name: 'Tgl', type: 'date', role: 'time', display_name: 'Tanggal' },
    { name: 'Total', type: 'rupiah', role: 'value', display_name: null },
  ],
};
export const FAKE_TOKENS = { input: 120, output: 45 };

type Json = Record<string, unknown>;
type Protocol = 'anthropic' | 'openai' | 'gemini' | 'chat';
type Finish = 'stop' | 'length';

const PROTOCOLS: Record<string, Protocol> = {
  'api.anthropic.com': 'anthropic',
  'api.openai.com': 'openai',
  'generativelanguage.googleapis.com': 'gemini',
  'api.deepseek.com': 'chat',
  'api.z.ai': 'chat',
  'open.bigmodel.cn': 'chat',
  'openrouter.ai': 'chat',
};
const PATHS: Record<string, RegExp> = {
  'api.anthropic.com': /^\/v1\/messages$/,
  'api.openai.com': /^\/v1\/responses$/,
  'generativelanguage.googleapis.com': /^\/v1beta\/models\/[\w.-]+:generateContent$/,
  'api.deepseek.com': /^\/chat\/completions$/,
  'api.z.ai': /^\/api\/paas\/v4\/chat\/completions$/,
  'open.bigmodel.cn': /^\/api\/paas\/v4\/chat\/completions$/,
  'openrouter.ai': /^\/api\/v1\/chat\/completions$/,
};

export type Recorded = { host: string; path: string; headers: Headers; body: Json; text: string };

function readKey(protocol: Protocol, headers: Headers): string | null {
  if (protocol === 'anthropic') return headers.get('x-api-key');
  if (protocol === 'gemini') return headers.get('x-goog-api-key');
  return headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? null;
}

/** OpenAI strict mode: every field is in `required` and objects are closed. */
function isStrictSchema(s: unknown): boolean {
  if (typeof s !== 'object' || s === null) return true;
  if (Array.isArray(s)) return s.every(isStrictSchema);
  const o = s as Json;
  if (o.type === 'object') {
    const fields = Object.keys((o.properties ?? {}) as Json);
    const required = (o.required ?? []) as string[];
    if (o.additionalProperties !== false || fields.some((f) => !required.includes(f))) return false;
  }
  return Object.values(o).every(isStrictSchema);
}

function wrongShape(host: string, b: Json, text: string): string | null {
  const pick = (...path: string[]) =>
    path.reduce<unknown>((o, k) => (o as Json | undefined)?.[k], b);
  switch (host) {
    case 'api.anthropic.com':
      if (typeof b.max_tokens !== 'number') return 'max_tokens required';
      if (b.tool_choice) return 'forced tool use is rejected by the newest models';
      return pick('output_config', 'format', 'type') === 'json_schema' ? null : 'no schema';
    case 'api.openai.com':
      if (b.store !== false) return 'store harus false';
      if (pick('text', 'format', 'type') !== 'json_schema') return 'no schema';
      return isStrictSchema(pick('text', 'format', 'schema')) ? null : 'schema is not strict';
    case 'generativelanguage.googleapis.com':
      if (pick('generationConfig', 'responseMimeType') !== 'application/json') return 'not json';
      return pick('generationConfig', 'responseJsonSchema') ? null : 'no schema';
    case 'openrouter.ai':
      if (pick('provider', 'require_parameters') !== true) return 'require_parameters required';
      return pick('response_format', 'type') === 'json_schema' ? null : 'no schema';
    default:
      // DeepSeek and GLM only know json_object, so the schema must be in the message.
      if (pick('response_format', 'type') !== 'json_object') return 'only json_object';
      return /json/i.test(text) && text.includes('display_name')
        ? null
        : 'schema not in the message';
  }
}

function errorBody(host: string, status: number, kind: Scenario, echoed: string): Json {
  const message = `Rejected: ${echoed}`;
  switch (PROTOCOLS[host]) {
    case 'anthropic': {
      const type = {
        401: 'authentication_error',
        402: 'billing_error',
        403: 'permission_error',
        429: 'rate_limit_error',
      }[status];
      return {
        type: 'error',
        error: { type: type ?? 'api_error', message },
        request_id: 'req_1',
      };
    }
    case 'openai': {
      const code = { 401: 'invalid_api_key', 403: 'unsupported_country_region_territory' }[status];
      const quota =
        kind === 'balance_exhausted' ? 'credit_balance_exhausted' : 'rate_limit_exceeded';
      return {
        error: {
          message,
          type: kind === 'balance_exhausted' ? 'insufficient_quota' : 'invalid_request_error',
          param: null,
          code: code ?? (status === 429 ? quota : null),
        },
      };
    }
    case 'gemini':
      return {
        error: {
          code: status,
          message,
          status:
            { 400: 'INVALID_ARGUMENT', 403: 'PERMISSION_DENIED', 429: 'RESOURCE_EXHAUSTED' }[
              status
            ] ?? 'INTERNAL',
          details:
            kind === 'wrong_key'
              ? [
                  {
                    '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
                    reason: 'API_KEY_INVALID',
                    domain: 'googleapis.com',
                  },
                ]
              : [],
        },
      };
    default:
      if (host === 'openrouter.ai') return { error: { code: status, message } };
      if (host === 'api.deepseek.com') {
        return {
          error: { message, type: 'error', param: null, code: 'invalid_request_error' },
        };
      }
      return {
        error: {
          code:
            kind === 'balance_exhausted'
              ? '1113'
              : ({ 401: '1000', 429: '1302' }[status] ?? '1234'),
          message,
        },
      };
  }
}

function errorStatus(host: string, kind: Scenario): number | null {
  if (kind === 'wrong_key') return PROTOCOLS[host] === 'gemini' ? 400 : 401;
  if (kind === 'access_denied') return 403;
  if (kind === 'rate_limited') return 429;
  if (kind === 'error_500') return 500;
  if (kind === 'balance_exhausted') {
    return host === 'api.openai.com' || host === 'api.z.ai' || host === 'open.bigmodel.cn'
      ? 429
      : 402;
  }
  return null;
}

function goodBody(host: string, model: string, text: string, finish: Finish): Json {
  const { input, output } = FAKE_TOKENS;
  switch (PROTOCOLS[host]) {
    case 'anthropic':
      return {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model,
        content: [
          { type: 'thinking', thinking: '', signature: 'c2ln' },
          { type: 'text', text: text },
        ],
        stop_reason: finish === 'stop' ? 'end_turn' : 'max_tokens',
        stop_sequence: null,
        usage: { input_tokens: input, output_tokens: output },
      };
    case 'openai':
      return {
        id: 'resp_1',
        object: 'response',
        created_at: 1_797_000_000,
        status: finish === 'stop' ? 'completed' : 'incomplete',
        error: null,
        incomplete_details: finish === 'stop' ? null : { reason: 'max_output_tokens' },
        model,
        output: [
          { type: 'reasoning', id: 'rs_1', summary: [] },
          {
            type: 'message',
            id: 'msg_1',
            status: 'completed',
            role: 'assistant',
            content: [{ type: 'output_text', text: text, annotations: [] }],
          },
        ],
        usage: {
          input_tokens: input,
          input_tokens_details: { cached_tokens: 0 },
          output_tokens: output,
          output_tokens_details: { reasoning_tokens: 10 },
          total_tokens: input + output,
        },
      };
    case 'gemini':
      return {
        candidates: [
          {
            content: { role: 'model', parts: [{ text: text }] },
            finishReason: finish === 'stop' ? 'STOP' : 'MAX_TOKENS',
            index: 0,
          },
        ],
        usageMetadata: {
          promptTokenCount: input,
          candidatesTokenCount: output,
          totalTokenCount: input + output,
        },
        modelVersion: model,
        responseId: 'r1',
      };
    default:
      return {
        id: 'chatcmpl-1',
        object: 'chat.completion',
        created: 1_797_000_000,
        model,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: text, reasoning_content: 'thought about it' },
            finish_reason: finish,
          },
        ],
        usage: { prompt_tokens: input, completion_tokens: output, total_tokens: input + output },
      };
  }
}

const ANSWER_TEXT: Partial<Record<Scenario, string>> = {
  not_json: 'Sure, here is the result: column Tgl is a date.',
  wrong_schema: JSON.stringify({ columns: [{ name: 'Tgl', type: 'DROP TABLE', role: 'time' }] }),
  // DeepSeek replaces an answer that is not JSON with spaces.
  empty: '    ',
  truncated: '{"columns":[{"name":"Tg',
};

export type FakeServer = { port: number; recorded: Recorded[]; close: () => Promise<void> };

/** Incoming address: `/{real host}{real path}`, with the scenario in the `x-scenario` header. */
export function startFakeServer(hostname = '127.0.0.1', port = 0): FakeServer {
  const recorded: Recorded[] = [];
  const stop = new AbortController();
  const server = Deno.serve(
    { hostname, port, signal: stop.signal, onListen: () => {} },
    async (req) => {
      const [, host = '', ...rest] = new URL(req.url).pathname.split('/');
      const path = `/${rest.join('/')}`;
      const scenario = (req.headers.get('x-scenario') ?? 'good') as Scenario;
      const text = await req.text();
      const protocol = PROTOCOLS[host];
      if (req.method !== 'POST' || !protocol || !PATHS[host]?.test(path)) {
        return Response.json({ error: { message: 'wrong address' } }, { status: 404 });
      }
      const body = JSON.parse(text) as Json;
      recorded.push({ host, path, headers: req.headers, body, text });

      const key = readKey(protocol, req.headers);
      if (!key) return Response.json({ error: { message: 'no key' } }, { status: 404 });
      const wrong = wrongShape(host, body, text);
      if (wrong) return Response.json({ error: { message: wrong } }, { status: 422 });

      const status = errorStatus(host, scenario);
      if (status) {
        return Response.json(errorBody(host, status, scenario, `${key} ${text}`), {
          status,
          headers: { 'x-echoed-key': key, 'retry-after': '30' },
        });
      }
      if (scenario === 'html_body') {
        return new Response(`<html>502 ${key}</html>`, {
          headers: { 'content-type': 'text/html' },
        });
      }
      if (scenario === 'redirect') {
        return new Response(null, {
          status: 307,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        });
      }

      const repeated = recorded.filter((t) => t.host === host).length > 1;
      const answer =
        scenario === 'wrong_then_good' && !repeated
          ? 'not JSON yet'
          : (ANSWER_TEXT[scenario] ?? JSON.stringify(GOOD_ANSWER));
      const model = String(body.model ?? path.match(/models\/([\w.-]+):/)?.[1]);
      const finish = scenario === 'truncated' ? 'length' : 'stop';
      const content = JSON.stringify(goodBody(host, model, answer, finish));

      if (scenario === 'slow') await pause(req.signal);
      if (scenario === 'slow_body') {
        const half = new TextEncoder().encode(content.slice(0, 20));
        const stream = new ReadableStream({
          async start(c) {
            c.enqueue(half);
            await pause(req.signal);
            c.close();
          },
        });
        return new Response(stream, { headers: { 'content-type': 'application/json' } });
      }
      return new Response(content, { headers: { 'content-type': 'application/json' } });
    },
  );
  return {
    port: server.addr.port,
    recorded,
    close: async () => {
      stop.abort();
      await server.finished;
    },
  };
}

function pause(signal: AbortSignal, ms = 5_000): Promise<void> {
  return new Promise((finish) => {
    const id = setTimeout(finish, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(id);
      finish();
    });
  });
}

/** Used as `baseFetch`, so the address guard has already checked the real address. */
export function fetchToFake(origin: string, scenario: Scenario): BaseFetch {
  return (address, init) => {
    const url = new URL(address);
    const headers = new Headers(init.headers);
    headers.set('x-scenario', scenario);
    return fetch(`${origin}/${url.hostname}${url.pathname}${url.search}`, {
      ...init,
      headers,
    });
  };
}
