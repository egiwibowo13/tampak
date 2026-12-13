/**
 * What the browser keeps so an opened dashboard can be read without internet: per account, one Cache
 * Storage entry per dashboard, sheet file, and edit list. No token or API key goes in here. The
 * service worker never sees these entries, it only keeps the app itself.
 */
import {
  downloadParquet,
  getSignedInUser,
  listRowEdits,
  type SignedInUser,
  signOut,
} from '@tampak/api';
import { AppError, type RowEdit, readAppError } from '@tampak/core';
import { client, requireClient } from './client';

const PREFIX = 'tampak-user-';
/** Who is signed in on this device, for the moments the sign in cannot be checked with the server. */
const USER_KEY = 'tampak-signed-in';
/** Where the Supabase library keeps the session. */
const SESSION_KEY = /^sb-.+-auth-token/;

export const isNetworkError = (e: unknown) => readAppError(e)?.code === 'network';

export function rememberedUser(): SignedInUser | null {
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as SignedInUser | null;
    return user && typeof user.id === 'string' ? user : null;
  } catch {
    return null;
  }
}

export const rememberUser = (user: SignedInUser) =>
  localStorage.setItem(USER_KEY, JSON.stringify(user));

/** Removes the copies of every account except `keep`. */
export async function purgeCopies(keep?: string): Promise<void> {
  if (!('caches' in window)) return;
  for (const name of await caches.keys())
    if (name.startsWith(PREFIX) && name !== `${PREFIX}${keep}`) await caches.delete(name);
}

export async function forgetUser(): Promise<void> {
  localStorage.removeItem(USER_KEY);
  await purgeCopies();
}

const hasSession = () => Object.keys(localStorage).some((key) => SESSION_KEY.test(key));

/**
 * The signed in user for route guards. Without internet the session library cannot renew an old
 * session and would answer "nobody", so the user remembered on this device is used then.
 */
export async function currentUser(): Promise<SignedInUser | null> {
  if (!client) return null;
  const known = rememberedUser();
  // Asking the library would take half a minute while it tries to renew the session.
  if (!navigator.onLine) {
    if (!hasSession()) return null;
    if (known) return known;
  }
  try {
    const user = await getSignedInUser(client);
    if (user) rememberUser(user);
    else await forgetUser();
    return user;
  } catch (e) {
    return isNetworkError(e) ? known : null;
  }
}

/** Signs out of this browser and removes what it kept, also without internet. */
export async function signOutHere(): Promise<void> {
  if (navigator.onLine) await signOut(requireClient());
  // The library keeps the session when it cannot reach the server.
  for (const key of Object.keys(localStorage))
    if (SESSION_KEY.test(key)) localStorage.removeItem(key);
  await forgetUser();
}

const address = (path: string) => `${location.origin}/__offline/${path}`;

/** Only for the account that is signed in. A failure (a full disk) only means no copy. */
export async function keepCopy(userId: string, path: string, body: BodyInit): Promise<void> {
  const signedIn = () => rememberedUser()?.id === userId;
  if (!('caches' in window) || !signedIn()) return;
  try {
    const cache = await caches.open(`${PREFIX}${userId}`);
    await cache.put(address(path), new Response(body));
    // Signed out while writing.
    if (!signedIn()) await caches.delete(`${PREFIX}${userId}`);
  } catch {}
}

export async function readCopy(userId: string, path: string): Promise<Response | undefined> {
  if (!('caches' in window)) return undefined;
  return caches.match(address(path), { cacheName: `${PREFIX}${userId}` });
}

/** The paths kept for an account that start with `prefix`. */
export async function listCopies(userId: string, prefix: string): Promise<string[]> {
  if (!('caches' in window) || !(await caches.has(`${PREFIX}${userId}`))) return [];
  const cache = await caches.open(`${PREFIX}${userId}`);
  const start = address('');
  return (await cache.keys())
    .map((request) => request.url.slice(start.length))
    .filter((path) => path.startsWith(prefix));
}

export async function dropCopy(userId: string, path: string): Promise<void> {
  if (!('caches' in window)) return;
  await (await caches.open(`${PREFIX}${userId}`)).delete(address(path));
}

export const filePath = (sheetId: string, version: number) =>
  `sheet/${sheetId}/v${version}.parquet`;
const editsPath = (sheetId: string, version: number) => `sheet/${sheetId}/edits-v${version}`;

const notKept = () =>
  new AppError(
    'network',
    'Bagian ini belum tersimpan di perangkat ini. Sambungkan internet, lalu buka lagi.',
  );

/** The server first, so nothing old is shown while it can be reached. The copy is for offline. */
async function fresh<T>(
  path: string,
  load: () => Promise<T>,
  pack: (value: T) => BodyInit,
  unpack: (copy: Response) => Promise<T>,
): Promise<T> {
  const userId = rememberedUser()?.id;
  if (navigator.onLine) {
    try {
      const value = await load();
      if (userId) await keepCopy(userId, path, pack(value));
      return value;
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }
  const copy = userId ? await readCopy(userId, path) : undefined;
  if (!copy) throw notKept();
  return unpack(copy);
}

/** The Parquet file of one sheet version. */
export const sheetFile = (sheetId: string, version: number): Promise<Uint8Array> =>
  fresh(
    filePath(sheetId, version),
    () => downloadParquet(requireClient(), { sheet_id: sheetId, version }),
    (bytes) => bytes.slice(),
    async (copy) => new Uint8Array(await copy.arrayBuffer()),
  );

export const sheetEdits = (sheetId: string, version: number): Promise<RowEdit[]> =>
  fresh(
    editsPath(sheetId, version),
    () => listRowEdits(requireClient(), sheetId, version),
    (edits) => JSON.stringify(edits),
    (copy) => copy.json() as Promise<RowEdit[]>,
  );
