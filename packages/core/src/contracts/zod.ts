import { z } from 'zod';

// Zod probes `new Function()` when the first object schema is created. CSP blocks it and reports a
// violation on every page, so it is turned off before any schema exists. Always import `z` from here.
z.config({ jitless: true });

export { z };
