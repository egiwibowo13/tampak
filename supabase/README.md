# Supabase

This directory holds the local configuration for the Tampak Supabase project, along with the migrations, functions, tests, and the proof scripts. Commit it, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `pnpm supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

Only the local stack is used here. `db push`, `functions deploy`, and `secrets set` against a real project are for the project owner to run.

## Database

| Command | Purpose |
|---|---|
| `pnpm supabase start` | Start the local stack (needs Docker) |
| `pnpm supabase db reset` | Rebuild the database from `migrations/` |
| `pnpm supabase test db` | Run the pgTAP tests in `tests/` |
| `pnpm supabase gen types typescript --local > packages/api/src/database.types.ts` | Regenerate the types after a schema change |
| `pnpm --filter @tampak/api test:integration` | Integration tests of `packages/api` against the local stack with two users |

## AI providers

`prove` needs `pnpm supabase start` running. Run every command from the repo root.

| Command | Purpose |
|---|---|
| `pnpm exec deno task --config supabase/functions/_shared/deno.json check` | Type check |
| `pnpm exec deno task --config supabase/functions/_shared/deno.json test` | Unit tests with a fake server |
| `pnpm exec deno task --config supabase/functions/_shared/deno.json prove` | Test on the local Edge Runtime, every provider against the fake server |
| `pnpm exec deno task --config supabase/functions/_shared/deno.json prove real` | Test on the local Edge Runtime against the real providers. Costs a very small amount |

`pnpm test:functions` runs `check` and `test`.

`prove real` reads keys from `TAMPAK_TEST_KEY_ANTHROPIC`, `_OPENAI`, `_GEMINI`, `_DEEPSEEK`, `_GLM_GLOBAL`, `_GLM_CHINA`, and `_OPENROUTER`. A provider with an empty key is skipped. Set them with `read -rs` so the key stays out of the terminal history:

```bash
read -rs TAMPAK_TEST_KEY_ANTHROPIC && export TAMPAK_TEST_KEY_ANTHROPIC
```

`prove` takes over the stack's edge runtime container and removes it at the end. The next `functions serve` creates it again.

- The `deno.json` of every function uses the same package versions as `functions/_shared/deno.json`. A test fails if the versions differ
- `AI_ALLOWED_HOSTS` replaces the list of provider hosts. It holds public host names separated by commas, without `https://` and without a port
