import type { SupabaseClient } from '@supabase/supabase-js';
import { check, StoreFailed, userIdFromToken } from '../_shared/store.ts';
import type { AccountStore } from './handler.ts';

const BUCKET = 'data';
const PAGE = 1000;

export function createStore(db: SupabaseClient): AccountStore {
  const bucket = db.storage.from(BUCKET);

  /** Empties a folder and its subfolders. A folder disappears with its last file. */
  async function empty(folder: string): Promise<void> {
    for (;;) {
      const { data, error } = await bucket.list(folder, { limit: PAGE });
      check(error);
      if (!data || data.length === 0) return;
      // Folders have no id.
      for (const entry of data) if (!entry.id) await empty(`${folder}/${entry.name}`);
      const files = data.filter((e) => e.id).map((e) => `${folder}/${e.name}`);
      if (files.length === 0) {
        if (data.length < PAGE) return;
        throw new StoreFailed();
      }
      const removed = await bucket.remove(files);
      check(removed.error);
      // Without this, a file that cannot be removed would be listed forever.
      if (!removed.data?.length) throw new StoreFailed();
    }
  }

  return {
    userId: (token) => userIdFromToken(db, token),
    deleteFiles: (userId) => empty(userId),
    async deleteUser(userId) {
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error && error.status !== 404) throw new StoreFailed();
    },
  };
}
