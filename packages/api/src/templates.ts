/** Personal templates of the signed in user. RLS keeps them apart. */
import { type Template, templateSchema } from '@tampak/core';
import type { TampakClient } from './client.ts';
import type { Database } from './database.types.ts';
import { ensureOk, unwrap } from './errors.ts';

type Spec = Database['public']['Tables']['templates']['Insert']['spec'];

export type SavedTemplate = { fingerprint: string; template: Template };

/** Newest first. One that this app version cannot read is left out. */
export async function listTemplates(client: TampakClient): Promise<SavedTemplate[]> {
  const rows = unwrap(
    await client
      .from('templates')
      .select('spec, fingerprint')
      .order('created_at', { ascending: false }),
  );
  return rows.flatMap((row) => {
    const spec = templateSchema.safeParse(row.spec);
    return spec.success && row.fingerprint
      ? [{ fingerprint: row.fingerprint, template: spec.data }]
      : [];
  });
}

/** One template per fingerprint: saving again replaces it. */
export async function saveTemplate(
  client: TampakClient,
  { fingerprint, template }: SavedTemplate,
): Promise<void> {
  const spec = template as unknown as Spec;
  const found = unwrap(
    await client.from('templates').select('id').eq('fingerprint', fingerprint).limit(1),
  );
  const id = found[0]?.id;
  ensureOk(
    id
      ? await client.from('templates').update({ spec }).eq('id', id)
      : await client.from('templates').insert({ spec, fingerprint }),
  );
}
