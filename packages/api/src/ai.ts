import { type CellValue, type ColumnRole, type ColumnType, LIMITS } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError, currentUserId, databaseError, unwrap } from './errors.ts';
import { invokeFunction } from './functions.ts';

/** The same as in `supabase/functions/ai/handler.ts`, which cuts again on the server. */
const MAX_CELL_LENGTH = 100;
const MAX_MONTHLY_LIMIT = 100_000;
const ROWS_PER_PAGE = 1000;
const WIB_MS = 7 * 60 * 60 * 1000;

export type StructureRequest = {
  columns: { id: string; name: string }[];
  /** Values in the order of `columns`, such as `DetectionResult.rows`. Only the first 20 are sent. */
  rows: CellValue[][];
};

export type ColumnSuggestion = {
  id: string;
  type: ColumnType;
  role: ColumnRole;
  display_name: string;
};

/**
 * Sends the column names and the first 20 rows to the AI provider of the user, and nothing else.
 * One suggestion per column, in the same order. Nothing is saved.
 */
export async function suggestStructure(
  client: TampakClient,
  { columns, rows }: StructureRequest,
): Promise<ColumnSuggestion[]> {
  const answer = await invokeFunction<{ columns: ColumnSuggestion[] }>(
    client,
    'ai/suggest-structure',
    'POST',
    {
      columns: columns.map(({ id, name }) => ({ id, name })),
      rows: rows
        .slice(0, LIMITS.aiSampleRows)
        .map((row) =>
          row.map((v) => (typeof v === 'string' ? [...v].slice(0, MAX_CELL_LENGTH).join('') : v)),
        ),
    },
  );
  return answer.columns;
}

export type AiUsage = {
  /** Calls and tokens of the current month in WIB, the same month the limit uses. */
  month_calls: number;
  input_tokens: number;
  output_tokens: number;
  /** `null` means no monthly limit. */
  monthly_limit: number | null;
};

export async function getAiUsage(client: TampakClient, now = new Date()): Promise<AiUsage> {
  const id = await currentUserId(client);
  const local = new Date(now.getTime() + WIB_MS);
  const since = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - WIB_MS,
  ).toISOString();
  const profile = unwrap(
    await client.from('profiles').select('monthly_ai_limit').eq('id', id).single(),
  );
  const usage: AiUsage = {
    month_calls: 0,
    input_tokens: 0,
    output_tokens: 0,
    monthly_limit: profile.monthly_ai_limit,
  };
  for (;;) {
    const rows = unwrap(
      await client
        .from('ai_usage')
        .select('input_tokens, output_tokens')
        .gte('created_at', since)
        .order('id')
        .range(usage.month_calls, usage.month_calls + ROWS_PER_PAGE - 1),
    );
    for (const row of rows) {
      usage.input_tokens += row.input_tokens;
      usage.output_tokens += row.output_tokens;
    }
    usage.month_calls += rows.length;
    if (rows.length < ROWS_PER_PAGE) return usage;
  }
}

/** `null` removes the monthly limit. The limit of 60 calls per hour always applies. */
export async function setMonthlyAiLimit(client: TampakClient, limit: number | null): Promise<void> {
  if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= MAX_MONTHLY_LIMIT))
    throw appError('invalid_request', 'Isi batas bulanan dengan angka 1 sampai 100.000.');
  const id = await currentUserId(client);
  const response = await client
    .from('profiles')
    .update({ monthly_ai_limit: limit })
    .eq('id', id)
    .select('id');
  if (response.error) throw databaseError(response.error.code, response.status);
  if (!response.data?.length) throw appError('not_signed_in');
}
