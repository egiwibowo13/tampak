import { readOrigins } from '../_shared/http.ts';
import { assertEquals } from '../_shared/test-utils.ts';
import { type Dependencies, handle } from './handler.ts';

/** `failFiles` lists the calls of `deleteFiles` that fail, counted from 1. */
function setup(options: { failFiles?: number[]; failUser?: boolean } = {}) {
  const done: string[] = [];
  const logs: unknown[] = [];
  let fileCalls = 0;
  const deps: Dependencies = {
    origins: readOrigins('https://app.example.com'),
    log: (entry) => logs.push(entry),
    store: {
      userId: (token) => Promise.resolve(token.startsWith('token-') ? token.slice(6) : null),
      deleteFiles(user) {
        if (options.failFiles?.includes(++fileCalls)) return Promise.reject(new Error('x'));
        done.push(`files ${user}`);
        return Promise.resolve();
      },
      deleteUser(user) {
        if (options.failUser) return Promise.reject(new Error('x'));
        done.push(`user ${user}`);
        return Promise.resolve();
      },
    },
  };
  const send = async (method = 'DELETE', user: string | null = 'a', body?: string) => {
    const res = await handle(
      new Request('http://localhost/account?user_id=b', {
        method,
        headers: user ? { authorization: `Bearer token-${user}` } : {},
        body,
      }),
      deps,
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, done, logs };
}

Deno.test('files go before the user, then once more, and only of the token owner', async () => {
  const { send, done } = setup();
  const res = await send('DELETE', 'a', JSON.stringify({ user_id: 'b' }));
  assertEquals([res.status, res.body], [200, { deleted: true }]);
  assertEquals(done, ['files a', 'user a', 'files a']);
});

Deno.test('only DELETE with a valid token deletes', async () => {
  const { send, done } = setup();
  assertEquals((await send('DELETE', null)).status, 401);
  assertEquals((await send('GET')).status, 400);
  assertEquals((await send('POST')).status, 400);
  assertEquals(done, []);
});

Deno.test('when files cannot be removed the account stays', async () => {
  const { send, done } = setup({ failFiles: [1] });
  assertEquals((await send()).status, 500);
  assertEquals(done, []);
});

Deno.test('when the user cannot be removed the answer is an error, so it can be repeated', async () => {
  const { send } = setup({ failUser: true });
  assertEquals((await send()).status, 500);
});

Deno.test('a failed second sweep is logged, the account is already gone', async () => {
  const { send, logs } = setup({ failFiles: [2] });
  assertEquals((await send()).status, 200);
  assertEquals(logs, [{ function: 'account', failure: 'files_left_behind', user_id: 'a' }]);
});
