import { type AiUsage, getAiUsage, setMonthlyAiLimit } from '@tampak/api';
import { formatNumber, LIMITS } from '@tampak/core';
import { Button, Card, Input, useToast } from '@tampak/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';
import { ErrorNote, Loading } from './ErrorNote';

/** Calls this month and the optional monthly limit, counted in calls (K9). */
export function AiUsageCard({ userId }: { userId: string }) {
  const queryKey = ['ai-usage', userId] as const;
  const usage = useQuery({ queryKey, queryFn: () => getAiUsage(requireClient()) });

  return (
    <Card as="section" aria-labelledby="ai-usage-title" padding="lg">
      <h2 id="ai-usage-title" className="m-0 mb-3 text-title">
        Pemakaian
      </h2>
      {usage.isPending ? <Loading text="Memuat pemakaian" /> : null}
      {usage.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ErrorNote>{errorMessage(usage.error)}</ErrorNote>
          <Button variant="secondary" size="sm" onClick={() => usage.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : null}
      {usage.data ? <Usage usage={usage.data} queryKey={queryKey} /> : null}
    </Card>
  );
}

function Usage({ usage, queryKey }: { usage: AiUsage; queryKey: readonly unknown[] }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [limit, setLimit] = useState(usage.monthly_limit?.toString() ?? '');

  const save = useMutation({
    mutationFn: () => {
      // "1.000" is how a thousand is written here. Anything else that is not a number is refused.
      const text = limit.trim().replaceAll('.', '');
      const value = text === '' ? null : /^\d+$/.test(text) ? Number(text) : Number.NaN;
      return setMonthlyAiLimit(requireClient(), value);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      toast({ title: 'Batas bulanan disimpan', tone: 'success' });
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!save.isPending) save.mutate();
  };

  const tokens = usage.input_tokens + usage.output_tokens;

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-small">
        Bulan ini: <strong>{formatNumber(usage.month_calls)} panggilan AI</strong>,{' '}
        {formatNumber(tokens)} token.
      </p>
      <form onSubmit={submit} noValidate className="flex flex-wrap items-start gap-3">
        <Input
          label="Batas panggilan per bulan"
          inputMode="numeric"
          placeholder="Tanpa batas"
          className="min-w-0 flex-[0_1_300px]"
          hint={`Kosongkan jika tidak perlu. Batas ${formatNumber(LIMITS.aiCallsPerHour)} panggilan per jam tetap berlaku.`}
          value={limit}
          onChange={(e) => {
            setLimit(e.target.value);
            save.reset();
          }}
          {...(save.isError ? { error: errorMessage(save.error) } : {})}
        />
        <Button
          type="submit"
          variant="secondary"
          className="sm:mt-6.5"
          loading={save.isPending}
          loadingText="Menyimpan batas"
        >
          Simpan batas
        </Button>
      </form>
    </div>
  );
}
