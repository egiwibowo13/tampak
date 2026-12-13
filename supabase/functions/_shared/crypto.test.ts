import { decryptSecret, encryptSecret, readKeyring } from './crypto.ts';
import { assertEquals, assertRejects } from './test-utils.ts';

const V1 = btoa('1'.repeat(32));
const V2 = btoa('2'.repeat(32));
const SECRET = 'sk-ant-api03-SECRET0anthropic';

Deno.test('a secret survives the round trip and matches the database checks', async () => {
  const ring = await readKeyring({ TAMPAK_KEK_V1: V1 });
  const sealed = await encryptSecret(ring, SECRET, 'user-a');
  assertEquals(await decryptSecret(ring, sealed, 'user-a'), SECRET);
  assertEquals(/^[A-Za-z0-9+/]+={0,2}$/.test(sealed.ciphertext), true);
  assertEquals(/^[A-Za-z0-9+/]{16}$/.test(sealed.iv), true);
  assertEquals(atob(sealed.ciphertext).includes('SECRET'), false);
  assertEquals((await encryptSecret(ring, SECRET, 'user-a')).iv === sealed.iv, false, 'fresh IV');
});

Deno.test('another user id or a changed ciphertext is rejected', async () => {
  const ring = await readKeyring({ TAMPAK_KEK_V1: V1 });
  const sealed = await encryptSecret(ring, SECRET, 'user-a');
  await assertRejects(() => decryptSecret(ring, sealed, 'user-b'), DOMException);
  const flipped = (sealed.ciphertext.startsWith('A') ? 'B' : 'A') + sealed.ciphertext.slice(1);
  await assertRejects(
    () => decryptSecret(ring, { ...sealed, ciphertext: flipped }, 'user-a'),
    DOMException,
  );
});

Deno.test('rotation: V2 encrypts, V1 still opens', async () => {
  const old = await encryptSecret(await readKeyring({ TAMPAK_KEK_V1: V1 }), SECRET, 'u');
  const ring = await readKeyring({ TAMPAK_KEK_V1: V1, TAMPAK_KEK_V2: V2 });
  assertEquals(await decryptSecret(ring, old, 'u'), SECRET);
  assertEquals((await encryptSecret(ring, SECRET, 'u')).key_version, 2);
  await assertRejects(
    async () => decryptSecret(await readKeyring({ TAMPAK_KEK_V2: V2 }), old, 'u'),
    Error,
  );
});

Deno.test('a missing or short key fails at start without repeating the value', async () => {
  const bad: Record<string, string>[] = [
    {},
    { TAMPAK_KEK_V1: btoa('short') },
    { TAMPAK_KEK_V1: '***' },
  ];
  for (const env of bad) {
    const e = await assertRejects(() => readKeyring(env), Error);
    assertEquals(e.message.includes('***') || e.message.includes(btoa('short')), false);
  }
});
