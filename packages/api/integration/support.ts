import { execFileSync } from 'node:child_process';
import { createTampakClient, type TampakClient } from '../src/index.ts';

export const status = Object.fromEntries(
  execFileSync('pnpm', ['-w', 'exec', 'supabase', 'status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .split('\n')
    .flatMap((line) => {
      const match = /^([A-Z_]+)="(.*)"$/.exec(line);
      return match ? [[match[1] as string, match[2] as string]] : [];
    }),
);

export const newClient = (): TampakClient =>
  createTampakClient(status.API_URL ?? '', status.PUBLISHABLE_KEY ?? '', {
    persistSession: false,
  });

export async function signUpUser(): Promise<{ client: TampakClient; id: string }> {
  const client = newClient();
  const { data, error } = await client.auth.signUp({
    email: `${crypto.randomUUID()}@test.test`,
    password: crypto.randomUUID(),
  });
  if (error || !data.session) throw new Error('Sign up failed. Is the local stack running?');
  return { client, id: data.session.user.id };
}
