/** `ai_usage` and the monthly limit. Apart from `store.ts`, so `account` does not load AI code. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UsageStore } from './limits.ts';
import type { Provider } from './providers.ts';
import { check, StoreFailed } from './store.ts';

/** Every query filters by `user_id` itself. */
export function createUsageStore(db: SupabaseClient): UsageStore {
  return {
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
      const { data, error } = await db
        .from('ai_usage')
        .insert({ user_id: userId, feature, provider })
        .select('id')
        .single();
      check(error);
      return (data as { id: string }).id;
    },
  };
}
