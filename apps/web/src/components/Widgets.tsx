import type { SavedSheet } from '@tampak/api';
import type { WidgetSpec } from '@tampak/core';
import { Card, ChartCard, KpiCard, RankingList } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { errorMessage } from '../lib/messages';
import {
  categoryName,
  formatOf,
  formatter,
  periodName,
  seriesNames,
  trendOf,
} from '../lib/present';
import { readWidget } from '../lib/workers';
import { SheetTable } from './SheetTable';

// ECharts is large, so it is only loaded when a chart is shown.
const Chart = lazy(() => import('@tampak/ui/chart').then((m) => ({ default: m.Chart })));

type Item = { id: string; spec: WidgetSpec | null };

function useAnswer(sheet: SavedSheet, id: string, spec: WidgetSpec) {
  return useQuery({
    queryKey: ['widget', sheet.id, sheet.data_version, id],
    queryFn: () => readWidget(sheet.id, sheet.data_version, spec),
  });
}

function Kpi({ sheet, id, spec }: { sheet: SavedSheet; id: string; spec: WidgetSpec }) {
  const answer = useAnswer(sheet, id, spec);
  const result = answer.data?.shape === 'number' ? answer.data : null;
  const trend = result ? trendOf(result, spec.compare) : null;
  return (
    <KpiCard
      label={result?.period ? `${spec.title} ${periodName(result.period)}` : spec.title}
      value={
        answer.isError
          ? 'Belum bisa dihitung'
          : result
            ? formatter(formatOf(spec, sheet), true)(result.value)
            : 'Menghitung'
      }
      trend={trend?.text}
      direction={trend?.direction}
    />
  );
}

function ChartWidget({ sheet, id, spec }: { sheet: SavedSheet; id: string; spec: WidgetSpec }) {
  const answer = useAnswer(sheet, id, spec);
  const format = formatOf(spec, sheet);
  const long = formatter(format);
  const short = formatter(format, true);
  const wide = spec.kind === 'line' || spec.kind === 'area';

  const body = () => {
    if (answer.isError)
      return (
        <p role="alert" className="m-0 text-small text-danger">
          {errorMessage(answer.error)}
        </p>
      );
    const result = answer.data;
    if (result?.shape !== 'series') return <p className="m-0 text-small">Menghitung data</p>;
    if (result.categories.length === 0)
      return <p className="m-0 text-small text-ink-muted">Belum ada data</p>;

    const categories = result.categories.map((c) => categoryName(c, result.time_unit));
    const names = seriesNames(spec, result, sheet);
    const series = result.series.map((s, i) => ({
      name: names[i] ?? spec.title,
      values: s.values,
    }));
    if (spec.kind === 'ranking')
      return (
        <RankingList
          items={categories.map((label, i) => ({
            label,
            value: series[0]?.values[i] ?? null,
            text: long(series[0]?.values[i] ?? null),
          }))}
        />
      );
    // Screen readers get the numbers as text, shortened when there are very many.
    const listed = categories
      .slice(0, 20)
      .map(
        (label, i) =>
          `${label}: ${series.map((s) => `${series.length > 1 ? `${s.name} ` : ''}${long(s.values[i] ?? null)}`).join(', ')}`,
      )
      .join('. ');
    const more = categories.length > 20 ? `. Dan ${categories.length - 20} lainnya.` : '';
    return (
      <Suspense fallback={<p className="m-0 h-64 text-small">Memuat grafik</p>}>
        <Chart
          kind={spec.kind as 'line' | 'area' | 'bar' | 'bar_horizontal' | 'donut'}
          categories={categories}
          series={series}
          format={long}
          formatAxis={(v) => short(v).replace('Rp ', '')}
          summary={`${spec.title}. ${listed}${more}`}
        />
      </Suspense>
    );
  };

  return (
    <ChartCard
      title={spec.title}
      note={format === 'rupiah' ? 'dalam rupiah' : undefined}
      className={wide ? 'md:col-span-2' : undefined}
    >
      {body()}
    </ChartCard>
  );
}

export function Widgets({ sheet, items }: { sheet: SavedSheet; items: Item[] }) {
  const known = items.flatMap((w) => (w.spec ? [{ id: w.id, spec: w.spec }] : []));
  const cards = known.filter((w) => w.spec.kind === 'kpi');
  const charts = known.filter((w) => w.spec.kind !== 'kpi' && w.spec.kind !== 'table');
  const table = known.find((w) => w.spec.kind === 'table');
  return (
    <div className="flex flex-col gap-4">
      {cards.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {cards.map((w) => (
            <Kpi key={w.id} sheet={sheet} {...w} />
          ))}
        </div>
      ) : null}
      {charts.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {charts.map((w) => (
            <ChartWidget key={w.id} sheet={sheet} {...w} />
          ))}
        </div>
      ) : null}
      {known.length < items.length ? (
        <Card className="text-small text-ink-muted">
          Sebagian grafik belum bisa ditampilkan. Muat ulang halaman untuk memakai versi terbaru.
        </Card>
      ) : null}
      <SheetTable sheet={sheet} title={table?.spec.title ?? `Data ${sheet.name}`} />
    </div>
  );
}
