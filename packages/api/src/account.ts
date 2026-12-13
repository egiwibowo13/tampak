import type { TampakClient } from './client.ts';
import { invokeFunction } from './functions.ts';

/**
 * Deletes the signed in account with all dashboards, files, and the API key. At once and for good
 * (K15), so ask for confirmation first. Signs out on this device when done.
 */
export async function deleteAccount(client: TampakClient): Promise<void> {
  await invokeFunction(client, 'account', 'DELETE');
  // The account is gone, so only the session kept in this browser is left to remove.
  await client.auth.signOut({ scope: 'local' });
}
