import { z } from 'zod';
import { requestStructured } from '../_shared/ai.ts';
import { readKeyring } from '../_shared/crypto.ts';
import { readOrigins } from '../_shared/http.ts';
import { createDb } from '../_shared/store.ts';
import { handle } from './handler.ts';
import { createStore } from './store.ts';

const store = createStore(createDb());
const keyring = await readKeyring(Deno.env.toObject());
const origins = readOrigins(Deno.env.get('TAMPAK_APP_ORIGINS'));
const schema = z.strictObject({ ok: z.boolean() });

Deno.serve((req) =>
  handle(req, {
    store,
    keyring,
    origins,
    async testKey(ready) {
      await requestStructured({
        ready,
        schema,
        instructions: 'Set ok to true.',
        data: 'ping',
        timeoutMs: 30_000,
      });
    },
    // biome-ignore lint/suspicious/noConsole: the function log, fixed fields only
    log: (entry) => console.error(JSON.stringify(entry)),
  }),
);
