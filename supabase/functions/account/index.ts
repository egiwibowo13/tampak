import { readOrigins } from '../_shared/http.ts';
import { createDb } from '../_shared/store.ts';
import { handle } from './handler.ts';
import { createStore } from './store.ts';

const store = createStore(createDb());
const origins = readOrigins(Deno.env.get('TAMPAK_APP_ORIGINS'));

Deno.serve((req) =>
  handle(req, {
    store,
    origins,
    // biome-ignore lint/suspicious/noConsole: the function log, fixed fields only
    log: (entry) => console.error(JSON.stringify(entry)),
  }),
);
