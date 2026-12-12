import { AlamatDitolak, bacaHostDiizinkan, buatFetchAman, HOST_BAWAAN } from './fetch-aman.ts';
import { assertEquals, assertRejects, assertThrows } from './uji.ts';

const bawaan = bacaHostDiizinkan(undefined);

/** Mencatat panggilan yang lolos. Serangan tidak boleh pernah sampai ke sini. */
function pengintai(balas: () => Response = () => new Response('ok')) {
  const lolos: { url: string; init: RequestInit }[] = [];
  const aman = buatFetchAman(bawaan, (url, init) => {
    lolos.push({ url, init });
    return Promise.resolve(balas());
  });
  return { aman, lolos };
}

const SERANGAN = [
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
  'https://user:rahasia@api.openai.com/v1',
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
  'https://аpi.openai.com/v1', // huruf "а" Kiril
  '//api.openai.com/v1',
  '',
];

for (const alamat of SERANGAN) {
  Deno.test(`ditolak sebelum ada permintaan: ${alamat || '(kosong)'}`, async () => {
    const { aman, lolos } = pengintai();
    const galat = await assertRejects(() => aman(alamat), AlamatDitolak);
    assertEquals(lolos.length, 0);
    assertEquals(galat.message.includes('rahasia'), false);
  });
}

Deno.test('host bawaan lolos, dan port 443 dianggap port bawaan', async () => {
  const { aman, lolos } = pengintai();
  for (const host of HOST_BAWAAN) await aman(`https://${host}/v1/x`);
  await aman('https://API.OPENAI.COM:443/v1/x');
  assertEquals(lolos.length, HOST_BAWAAN.length + 1);
});

Deno.test('yang diteruskan adalah alamat hasil pemeriksaan, bukan teks aslinya', async () => {
  const { aman, lolos } = pengintai();
  await aman('https://api.openai.com\\.evil.com/');
  assertEquals(lolos[0]?.url, 'https://api.openai.com/.evil.com/');
});

Deno.test('objek Request ditolak karena bisa membawa redirect: follow', async () => {
  const { aman, lolos } = pengintai();
  await assertRejects(() => aman(new Request('https://api.openai.com/v1')), AlamatDitolak);
  assertEquals(lolos.length, 0);
});

Deno.test('redirect tidak diikuti walaupun pemanggil memintanya', async () => {
  for (const status of [301, 302, 303, 307, 308]) {
    const { aman, lolos } = pengintai(
      () => new Response(null, { status, headers: { location: 'http://169.254.169.254/' } }),
    );
    await assertRejects(
      () => aman('https://api.openai.com/v1', { redirect: 'follow' }),
      AlamatDitolak,
    );
    assertEquals(lolos.length, 1);
    assertEquals(lolos[0]?.init.redirect, 'manual');
  }
});

Deno.test('redirect sungguhan lewat jaringan: tujuan tidak pernah dihubungi', async () => {
  let tujuan = 0;
  const berhenti = new AbortController();
  const server = Deno.serve(
    { hostname: '127.0.0.1', port: 0, signal: berhenti.signal, onListen: () => {} },
    (req) => {
      if (new URL(req.url).pathname === '/tujuan') {
        tujuan++;
        return new Response('rahasia');
      }
      return Response.redirect(new URL('/tujuan', req.url), 302);
    },
  );
  const aman = buatFetchAman(bawaan, (_url, init) =>
    fetch(`http://127.0.0.1:${server.addr.port}/`, init),
  );
  await assertRejects(() => aman('https://api.openai.com/v1'), AlamatDitolak);
  assertEquals(tujuan, 0);
  berhenti.abort();
  await server.finished;
});

Deno.test('AI_HOST_DIIZINKAN mengganti daftar bawaan', async () => {
  const daftar = bacaHostDiizinkan(' Api.Contoh.com , openrouter.ai ');
  assertEquals([...daftar], ['api.contoh.com', 'openrouter.ai']);
  const aman = buatFetchAman(daftar, () => Promise.resolve(new Response('ok')));
  await aman('https://api.contoh.com/');
  await assertRejects(() => aman('https://api.openai.com/'), AlamatDitolak);
  assertEquals([...bacaHostDiizinkan('')], [...HOST_BAWAAN]);
});

for (const isi of [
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
  Deno.test(`AI_HOST_DIIZINKAN menolak "${isi}"`, () => {
    assertThrows(() => bacaHostDiizinkan(isi), 'AI_HOST_DIIZINKAN');
  });
}
