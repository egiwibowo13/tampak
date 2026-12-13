/** Database access shared by the functions. The secret key is not limited by RLS. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export class StoreFailed extends Error {
  override readonly name = 'StoreFailed';
}

export function check(error: unknown): void {
  if (error) throw new StoreFailed();
}

export function createDb(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const secretKey = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
  if (!url || !secretKey) throw new Error('SUPABASE_URL or SUPABASE_SECRET_KEYS is not set');
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Asks the Auth server, so the token of a signed out or deleted user is refused. */
export async function userIdFromToken(db: SupabaseClient, token: string): Promise<string | null> {
  const { data, error } = await db.auth.getUser(token);
  if (error && (error.status === undefined || error.status >= 500)) throw new StoreFailed();
  return data.user?.id ?? null;
}
