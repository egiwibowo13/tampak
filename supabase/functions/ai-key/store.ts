import { createClient } from '@supabase/supabase-js';
import type { Provider } from '../_shared/providers.ts';
import type { KeyInfo, KeyStore } from './handler.ts';

const INFO_COLUMNS = 'provider, last_four, updated_at';

class StoreFailed extends Error {
  override readonly name = 'StoreFailed';
}

function check(error: unknown): void {
  if (error) throw new StoreFailed();
}

/** The secret key is not limited by RLS, so every query filters by `user_id` itself. */
export function createStore(url: string, secretKey: string): KeyStore {
  const db = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async userId(token) {
      const { data, error } = await db.auth.getUser(token);
      if (error && (error.status === undefined || error.status >= 500)) throw new StoreFailed();
      return data.user?.id ?? null;
    },
    async readKey(userId) {
      const { data, error } = await db
        .from('ai_keys')
        .select(INFO_COLUMNS)
        .eq('user_id', userId)
        .maybeSingle();
      check(error);
      return data as KeyInfo | null;
    },
    async saveKey(userId, key) {
      const { data, error } = await db
        .from('ai_keys')
        .upsert({ ...key, user_id: userId, updated_at: new Date().toISOString() })
        .select(INFO_COLUMNS)
        .single();
      check(error);
      return data as KeyInfo;
    },
    async deleteKey(userId) {
      check((await db.from('ai_keys').delete().eq('user_id', userId)).error);
    },
    async countCalls(userId, since) {
      const { count, error } = await db
        .from('ai_usage')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('created_at', since.toISOString());
      check(error);
      if (count === null) throw new StoreFailed();
      return count;
    },
    async monthlyLimit(userId) {
      const { data, error } = await db
        .from('profiles')
        .select('monthly_ai_limit')
        .eq('id', userId)
        .maybeSingle();
      check(error);
      return (data?.monthly_ai_limit as number | null | undefined) ?? null;
    },
    async recordCall(userId, feature: string, provider: Provider) {
      check((await db.from('ai_usage').insert({ user_id: userId, feature, provider })).error);
    },
  };
}
