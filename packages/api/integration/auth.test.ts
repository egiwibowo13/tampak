// Needs the local Supabase stack, including the Edge Runtime for `ai-key`.
import { describe, expect, it } from 'vitest';
import {
  deleteAiKey,
  getAiKeyStatus,
  getSignedInUser,
  saveAiKey,
  signIn,
  signOut,
  signUp,
} from '../src/index.ts';
import { newClient, signUpUser } from './support.ts';

const newCredentials = () => ({
  email: `${crypto.randomUUID()}@test.test`,
  password: crypto.randomUUID(),
});

describe('email and password', () => {
  it('signs up, gets a profile, signs out, and signs in again', async () => {
    const client = newClient();
    const credentials = newCredentials();
    const user = await signUp(client, credentials);
    expect((await client.from('profiles').select('id, quota_mb')).data).toEqual([
      { id: user.id, quota_mb: 15 },
    ]);
    await signOut(client);
    expect(await getSignedInUser(client)).toBeNull();
    expect(await signIn(client, credentials)).toEqual(user);
  });

  it('answers with a message the user can act on', async () => {
    const credentials = newCredentials();
    await signUp(newClient(), credentials);
    await expect(signUp(newClient(), credentials)).rejects.toThrow(/sudah terdaftar/);
    await expect(
      signIn(newClient(), { ...credentials, password: 'wrong-password' }),
    ).rejects.toThrow(/salah/);
  });

  it('is refused by the server itself below 8 characters', async () => {
    const { error } = await newClient().auth.signUp({ ...newCredentials(), password: 'abc1234' });
    expect(error?.code).toBe('weak_password');
  });
});

// CORS is tested in Deno: the local gateway replaces the header of the function with `*`.
describe('ai-key', () => {
  it('reports no key, refuses bad input, and needs a signed in user', async () => {
    const { client } = await signUpUser();
    expect(await getAiKeyStatus(client)).toEqual({ connected: false });
    expect(await deleteAiKey(client)).toEqual({ connected: false });
    // Ambiguous, so nothing is sent to a provider.
    await expect(saveAiKey(client, 'sk-SECRET0ambiguous')).rejects.toMatchObject({
      code: 'invalid_request',
    });
    await expect(saveAiKey(client, 'short', 'openai')).rejects.toMatchObject({
      code: 'key_rejected',
    });
    await expect(getAiKeyStatus(newClient())).rejects.toMatchObject({ code: 'not_signed_in' });
  });
});
