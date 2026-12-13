import { AppError } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError } from './errors.ts';

/** K25. The same number as `minimum_password_length` in `supabase/config.jsonc`. */
export const PASSWORD_MIN_LENGTH = 8;

export type SignedInUser = { id: string; email: string };
export type Credentials = { email: string; password: string };

type AuthFailure = { name?: string; code?: string | undefined; status?: number | undefined };

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email atau kata sandi salah. Periksa lagi, lalu coba masuk.',
  user_already_exists: 'Email ini sudah terdaftar. Masuk dengan email ini.',
  email_exists: 'Email ini sudah terdaftar. Masuk dengan email ini.',
  weak_password: `Kata sandi terlalu pendek. Pakai minimal ${PASSWORD_MIN_LENGTH} karakter.`,
  email_address_invalid: 'Alamat email ini tidak bisa dipakai. Periksa penulisannya.',
  validation_failed: 'Alamat email ini tidak bisa dipakai. Periksa penulisannya.',
  signup_disabled: 'Pendaftaran sedang ditutup. Coba lagi nanti.',
  over_request_rate_limit: 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.',
};

export function authError(e: AuthFailure): AppError {
  if (e.name === 'AuthRetryableFetchError') return appError('network');
  const message = MESSAGES[e.status === 429 ? 'over_request_rate_limit' : (e.code ?? '')];
  return message ? new AppError('invalid_request', message) : appError('unknown');
}

const toUser = (user: { id: string; email?: string | undefined }): SignedInUser => ({
  id: user.id,
  email: user.email ?? '',
});

/** Signs in right away, there is no confirmation email (K21). */
export async function signUp(client: TampakClient, input: Credentials): Promise<SignedInUser> {
  const email = input.email.trim();
  if (input.password.length < PASSWORD_MIN_LENGTH) throw authError({ code: 'weak_password' });
  const { data, error } = await client.auth.signUp({ email, password: input.password });
  if (error) throw authError(error);
  if (!data.session) throw appError('unknown');
  return toUser(data.session.user);
}

export async function signIn(client: TampakClient, input: Credentials): Promise<SignedInUser> {
  const { data, error } = await client.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  });
  if (error) throw authError(error);
  return toUser(data.user);
}

/** Only this browser. Succeeds offline too, because the local session is removed either way. */
export async function signOut(client: TampakClient): Promise<void> {
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error && error.name !== 'AuthRetryableFetchError') throw authError(error);
}

/** The user of the stored session, or `null`. For route guards, the server still checks the JWT. */
export async function getSignedInUser(client: TampakClient): Promise<SignedInUser | null> {
  const { data, error } = await client.auth.getSession();
  if (error) throw authError(error);
  return data.session ? toUser(data.session.user) : null;
}

/** Also fires when another tab signs in or out. Returns the function that stops listening. */
export function onAuthChange(
  client: TampakClient,
  listener: (user: SignedInUser | null) => void,
): () => void {
  const { data } = client.auth.onAuthStateChange((_event, session) =>
    listener(session ? toUser(session.user) : null),
  );
  return () => data.subscription.unsubscribe();
}
