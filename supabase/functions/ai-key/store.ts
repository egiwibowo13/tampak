import type { SupabaseClient } from '@supabase/supabase-js';
import { check, userIdFromToken } from '../_shared/store.ts';
import { createUsageStore } from '../_shared/usage-store.ts';
import type { KeyInfo, KeyStore } from './handler.ts';

const INFO_COLUMNS = 'provider, last_four, updated_at';

/** The secret key is not limited by RLS, so every query filters by `user_id` itself. */
export function createStore(db: SupabaseClient): KeyStore {
  return {
    ...createUsageStore(db),
    userId: (token) => userIdFromToken(db, token),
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
  };
}
