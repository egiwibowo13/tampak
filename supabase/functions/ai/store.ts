import type { SupabaseClient } from '@supabase/supabase-js';
import { check, userIdFromToken } from '../_shared/store.ts';
import { createUsageStore } from '../_shared/usage-store.ts';
import type { AiStore, StoredKey } from './handler.ts';

/** The secret key is not limited by RLS, so every query filters by `user_id` itself. */
export function createStore(db: SupabaseClient): AiStore {
  return {
    ...createUsageStore(db),
    userId: (token) => userIdFromToken(db, token),
    async readSecret(userId) {
      const { data, error } = await db
        .from('ai_keys')
        .select('provider, ciphertext, iv, key_version')
        .eq('user_id', userId)
        .maybeSingle();
      check(error);
      return data as StoredKey | null;
    },
    async recordTokens(userId, callId, input, output) {
      const { error } = await db
        .from('ai_usage')
        .update({ input_tokens: input, output_tokens: output })
        .eq('user_id', userId)
        .eq('id', callId);
      check(error);
    },
  };
}
