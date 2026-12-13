/**
 * SQL text together with its parameters, so both always stay in the same order. Values only enter
 * through `param`, and names only through `column`.
 */
import { AppError, columnIdSchema } from '@tampak/core';

export type Sql = { text: string; params: (string | number)[] };

export const invalidSpec = () =>
  new AppError('invalid_spec', 'Data ini tidak bisa ditampilkan. Muat ulang halaman.');

/** Template tag. Only other `Sql` pieces can be inserted. */
export function sql(strings: TemplateStringsArray, ...parts: Sql[]): Sql {
  let text = strings[0] as string;
  const params: (string | number)[] = [];
  for (const [i, part] of parts.entries()) {
    text += part.text + (strings[i + 1] as string);
    params.push(...part.params);
  }
  return { text, params };
}

export const join = (parts: Sql[], separator: string): Sql => ({
  text: parts.map((p) => p.text).join(separator),
  params: parts.flatMap((p) => p.params),
});

/** A fixed keyword or number produced by our own code, never anything from a spec or a file. */
export const raw = (text: string): Sql => ({ text, params: [] });

export const param = (value: string | number): Sql => ({ text: '?', params: [value] });

export function column(id: string): Sql {
  if (!columnIdSchema.safeParse(id).success) throw invalidSpec();
  return raw(`"${id}"`);
}
