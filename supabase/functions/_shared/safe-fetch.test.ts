import { AddressRejected, createSafeFetch, DEFAULT_HOSTS, readAllowedHosts } from './safe-fetch.ts';
import { assertEquals, assertRejects, assertThrows } from './test-utils.ts';

const defaults = readAllowedHosts(undefined);

/** Records the calls that get through. An attack must never reach this. */
function spy(reply: () => Response = () => new Response('ok')) {
  const passed: { url: string; init: RequestInit }[] = [];
  const safe = createSafeFetch(defaults, (url, init) => {
    passed.push({ url, init });
    return Promise.resolve(reply());
  });
  return { safe, passed };
}

const ATTACKS = [
  'http://api.openai.com/v1',
  'ftp://api.openai.com/',
  'file:///etc/passwd',
  'data:application/json,{}',
  'https://evil.com/v1',
  'https://api.openai.com.evil.com/v1',
  'https://evil.com/api.openai.com',
  'https://evil.com#api.openai.com',
  'https://evil.com\\@api.openai.com/',
  'https://sub.api.openai.com/v1',
  'https://openai.com/v1',
  'https://api.openai.com./v1',
  'https://api.openai.com@evil.com/v1',
  'https://user:secret@api.openai.com/v1',
  'https://user@api.openai.com/v1',
  'https://api.openai.com:8443/v1',
  'https://api.openai.com:80/v1',
  'https://127.0.0.1/',
  'https://2130706433/',
  'https://0x7f.1/',
  'https://0177.0.0.1/',
  'https://127.1/',
  'https://[::1]/',
  'https://[::ffff:169.254.169.254]/',
  'https://169.254.169.254/latest/meta-data/',
  'https://localhost/',
  'https://kong:8000/',
  'https://kong/',
  'https://host.docker.internal/',
  'https://аpi.openai.com/v1', // Cyrillic letter "а"
  '//api.openai.com/v1',
  '',
];

for (const address of ATTACKS) {
  Deno.test(`rejected before any request: ${address || '(empty)'}`, async () => {
    const { safe, passed } = spy();
    const error = await assertRejects(() => safe(address), AddressRejected);
    assertEquals(passed.length, 0);
    assertEquals(error.message.includes('secret'), false);
  });
}

Deno.test('default hosts pass, and port 443 counts as the default port', async () => {
  const { safe, passed } = spy();
  for (const host of DEFAULT_HOSTS) await safe(`https://${host}/v1/x`);
  await safe('https://API.OPENAI.COM:443/v1/x');
  assertEquals(passed.length, DEFAULT_HOSTS.length + 1);
});

Deno.test('the checked address is forwarded, not the original text', async () => {
  const { safe, passed } = spy();
  await safe('https://api.openai.com\\.evil.com/');
  assertEquals(passed[0]?.url, 'https://api.openai.com/.evil.com/');
});

Deno.test('a Request object is rejected because it can carry redirect: follow', async () => {
  const { safe, passed } = spy();
  await assertRejects(() => safe(new Request('https://api.openai.com/v1')), AddressRejected);
  assertEquals(passed.length, 0);
});

Deno.test('redirect is not followed even when the caller asks for it', async () => {
  for (const status of [301, 302, 303, 307, 308]) {
    const { safe, passed } = spy(
      () => new Response(null, { status, headers: { location: 'http://169.254.169.254/' } }),
    );
    await assertRejects(
      () => safe('https://api.openai.com/v1', { redirect: 'follow' }),
      AddressRejected,
    );
    assertEquals(passed.length, 1);
    assertEquals(passed[0]?.init.redirect, 'manual');
  }
});

Deno.test('a real redirect over the network: the target is never contacted', async () => {
  let target = 0;
  const stop = new AbortController();
  const server = Deno.serve(
    { hostname: '127.0.0.1', port: 0, signal: stop.signal, onListen: () => {} },
    (req) => {
      if (new URL(req.url).pathname === '/target') {
        target++;
        return new Response('secret');
      }
      return Response.redirect(new URL('/target', req.url), 302);
    },
  );
  const safe = createSafeFetch(defaults, (_url, init) =>
    fetch(`http://127.0.0.1:${server.addr.port}/`, init),
  );
  await assertRejects(() => safe('https://api.openai.com/v1'), AddressRejected);
  assertEquals(target, 0);
  stop.abort();
  await server.finished;
});

Deno.test('AI_ALLOWED_HOSTS replaces the default list', async () => {
  const list = readAllowedHosts(' Api.Example-AI.com , openrouter.ai ');
  assertEquals([...list], ['api.example-ai.com', 'openrouter.ai']);
  const safe = createSafeFetch(list, () => Promise.resolve(new Response('ok')));
  await safe('https://api.example-ai.com/');
  await assertRejects(() => safe('https://api.openai.com/'), AddressRejected);
  assertEquals([...readAllowedHosts('')], [...DEFAULT_HOSTS]);
});

for (const value of [
  '*',
  '*.openai.com',
  'https://api.openai.com',
  'api.openai.com:8443',
  'api.openai.com/v1',
  '127.0.0.1',
  '2130706433',
  '[::1]',
  'localhost',
  'host.docker.internal',
  'db.local',
  'kong',
  'api.openai.com,',
  'user@api.openai.com',
]) {
  Deno.test(`AI_ALLOWED_HOSTS rejects "${value}"`, () => {
    assertThrows(() => readAllowedHosts(value), 'AI_ALLOWED_HOSTS');
  });
}
