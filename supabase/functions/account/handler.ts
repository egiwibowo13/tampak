/** `account`: DELETE removes the signed in user with all data, at once and for good (K15). */
import { AppError } from '../../../packages/core/src/contracts/errors.ts';
import { handleSignedIn } from '../_shared/handler.ts';

export type AccountStore = {
  userId(token: string): Promise<string | null>;
  /** Removes every Storage file of the user. */
  deleteFiles(userId: string): Promise<void>;
  /** Deletes the Auth user. Every table row goes with it. A user already gone is a success. */
  deleteUser(userId: string): Promise<void>;
};

export type Dependencies = {
  store: AccountStore;
  origins: ReadonlySet<string>;
  log(entry: Record<string, unknown>): void;
};

async function deleteAccount(userId: string, { store, log }: Dependencies) {
  // Files do not cascade, and once the user is gone nothing can ask for this again. So they go
  // first: if this fails the account stays, and the user can repeat the request.
  await store.deleteFiles(userId);
  await store.deleteUser(userId);
  // An upload from another tab may have landed in between. No new one can start now, because the
  // profile and the sheets are gone.
  await store
    .deleteFiles(userId)
    .catch(() => log({ function: 'account', failure: 'files_left_behind', user_id: userId }));
  return { deleted: true };
}

export function handle(req: Request, deps: Dependencies): Promise<Response> {
  return handleSignedIn(req, 'account', deps, (userId) => {
    if (req.method !== 'DELETE')
      throw new AppError('invalid_request', 'Permintaan ini tidak didukung.');
    return deleteAccount(userId, deps);
  });
}
