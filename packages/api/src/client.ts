import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types.ts';

export type TampakClient = SupabaseClient<Database>;

export type ClientOptions = {
  /** Default `true`: the session is kept in the browser so the user does not sign in again. */
  persistSession?: boolean;
  fetch?: typeof fetch;
};

/** Only accepts a publishable key, so a secret key pasted by mistake never reaches the browser. */
export function createTampakClient(
  url: string,
  publishableKey: string,
  options: ClientOptions = {},
): TampakClient {
  if (!publishableKey.startsWith('sb_publishable_'))
    throw new Error('The Tampak client only takes a publishable key (sb_publishable_).');
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: options.persistSession ?? true },
    ...(options.fetch ? { global: { fetch: options.fetch } } : {}),
  });
}
