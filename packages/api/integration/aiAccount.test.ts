// Needs the local Supabase stack, including the Edge Runtime for `ai` and `account`. No AI provider
// is called: the paths here stop before that, the rest is tested in Deno.

import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import {
  createImport,
  deleteAccount,
  getAiUsage,
  getSignedInUser,
  setMonthlyAiLimit,
  signIn,
  suggestStructure,
  uploadParquet,
} from '../src/index.ts';
import { newClient, signUpUser, status } from './support.ts';

const request = { columns: [{ id: 'c_a', name: 'Tgl' }], rows: [['12/12/2026']] };

describe('ai', () => {
  it('needs a signed in user with an own key', async () => {
    const { client } = await signUpUser();
    await expect(suggestStructure(client, request)).rejects.toMatchObject({ code: 'key_missing' });
    await expect(suggestStructure(newClient(), request)).rejects.toMatchObject({
      code: 'not_signed_in',
    });
  });

  it('reads the usage and changes only the own monthly limit', async () => {
    const [a, b] = [await signUpUser(), await signUpUser()];
    await setMonthlyAiLimit(a.client, 25);
    expect(await getAiUsage(a.client)).toEqual({
      month_calls: 0,
      input_tokens: 0,
      output_tokens: 0,
      monthly_limit: 25,
    });
    expect((await getAiUsage(b.client)).monthly_limit).toBeNull();
    await setMonthlyAiLimit(a.client, null);
    expect((await getAiUsage(a.client)).monthly_limit).toBeNull();
    await expect(setMonthlyAiLimit(a.client, 0)).rejects.toMatchObject({ code: 'invalid_request' });
  });
});

const admin = createClient(status.API_URL ?? '', status.SECRET_KEY ?? '', {
  auth: { persistSession: false },
});

async function userWithFile() {
  const user = await signUpUser();
  const saved = await createImport(user.client, {
    file_name: 'shop.xlsx',
    size_bytes: 10,
    sheets: [
      {
        name: 'Nov',
        table_area: 'A1:A3',
        header_row: 1,
        row_count: 2,
        size_bytes: 4,
        columns: [
          {
            id: 'c_a',
            source_column: 'A',
            original_name: 'x',
            display_name: 'x',
            type: 'text',
            role: 'category',
            text_format: { decimal: ',', date_order: 'day_first' },
            position: 0,
            confidence: 100,
          },
        ],
      },
    ],
  });
  const sheetId = saved.sheets[0]?.id as string;
  await uploadParquet(user.client, {
    sheet_id: sheetId,
    version: 1,
    bytes: new Uint8Array([1, 2, 3, 4]),
  });
  return { ...user, sheetId };
}

const files = async (userId: string, sheetId: string) =>
  (await admin.storage.from('data').list(`${userId}/${sheetId}`)).data?.map((f) => f.name);

describe('account', () => {
  it('deletes the own account with rows and files, and nothing of another user', async () => {
    const [a, b] = [await userWithFile(), await userWithFile()];
    const email = (await a.client.auth.getUser()).data.user?.email as string;
    const stillA = newClient();
    const session = (await a.client.auth.getSession()).data.session;
    await stillA.auth.setSession(session as NonNullable<typeof session>);

    await deleteAccount(a.client);
    expect(await getSignedInUser(a.client)).toBeNull();
    expect(await files(a.id, a.sheetId)).toEqual([]);
    expect((await admin.auth.admin.getUserById(a.id)).data.user).toBeNull();
    await expect(signIn(newClient(), { email, password: 'whatever-it-was' })).rejects.toThrow();
    // A token from before the deletion does nothing anymore.
    await expect(deleteAccount(stillA)).rejects.toMatchObject({ code: 'not_signed_in' });
    await expect(
      uploadParquet(stillA, { sheet_id: a.sheetId, version: 2, bytes: new Uint8Array([1]) }),
    ).rejects.toThrow();

    expect(await files(b.id, b.sheetId)).toEqual(['v1.parquet']);
    expect((await b.client.from('sheets').select('id')).data).toEqual([{ id: b.sheetId }]);
  });

  it('needs a signed in user', async () => {
    await expect(deleteAccount(newClient())).rejects.toMatchObject({ code: 'not_signed_in' });
  });
});
