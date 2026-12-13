import { createTampakClient, type TampakClient } from '@tampak/api';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** `null` when the build has no server address, so the app can say so instead of going blank. */
export const client: TampakClient | null = url && key ? createTampakClient(url, key) : null;

/** For pages behind the route guard, which only render when `client` exists. */
export function requireClient(): TampakClient {
  if (!client) throw new Error('VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is not set');
  return client;
}
