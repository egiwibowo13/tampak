import type { SavedSheet } from '@tampak/api';
import type { Filter, WidgetSpec } from '@tampak/core';
import { Card, ChartCard, KpiCard, RankingList, Select, Toggle } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { errorMessage } from '../lib/messages';
import {
  categoryName,
  formatOf,
  formatter,
  monthRange,
  periodName,
  seriesNames,
  trendOf,
} from '../lib/present';
import { readWidget } from '../lib/workers';
import { SheetTable } from './SheetTable';

// ECharts is large, so it is only loaded when a chart is shown.
const Chart = lazy(() => import('@tampak/ui/chart').then((m) => ({ default: m.Chart })));

type Item = { id: string; spec: WidgetSpec | null };

type CardProps = { sheet: SavedSheet; id: string; spec: WidgetSpec; filters: Filter[] };

function useAnswer({ sheet, id, spec, filters }: CardProps) {
  return useQuery({
    queryKey: ['widget', sheet.id, sheet.data_version, id, spec.compare ?? null, filters],
    queryFn: () => readWidget(sheet.id, sheet.data_version, spec, filters),
  });
}

function Kpi(props: CardProps) {
  const { sheet, spec } = props;
  const answer = useAnswer(props);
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

function ChartWidget(props: CardProps) {
  const { sheet, spec } = props;
  const answer = useAnswer(props);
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

/** The months found in the date column, newest first. */
function useMonths(sheet: SavedSheet, column: string | undefined) {
  return useQuery({
    queryKey: ['months', sheet.id, sheet.data_version, column],
    enabled: column !== undefined,
    queryFn: async () => {
      const spec: WidgetSpec = {
        version: 1,
        kind: 'line',
        title: 'Bulan',
        sheet_id: sheet.id,
        x: column as string,
        time_unit: 'month',
        measures: [{ agg: 'count' }],
      };
      const result = await readWidget(sheet.id, sheet.data_version, spec, []);
      if (result.shape !== 'series') return [];
      const counts = result.series[0]?.values ?? [];
      // Months without rows are filled in for charts, they are not worth choosing.
      return result.categories
        .filter((c, i): c is string => c !== null && Number(counts[i] ?? 0) > 0)
        .reverse();
    },
  });
}

type WidgetsProps = {
  sheet: SavedSheet;
  items: Item[];
  /** Why the data cannot be changed here. Without it the table is editable. */
  readOnly?: string;
  onEditsFull?: () => void;
};

export function Widgets({ sheet, items, readOnly, onEditsFull }: WidgetsProps) {
  const [month, setMonth] = useState('all');
  const [compare, setCompare] = useState(true);
  const dateColumn = sheet.columns.find((c) => c.role === 'time' && c.type === 'date')?.id;
  const months = useMonths(sheet, dateColumn).data ?? [];
  const filters: Filter[] =
    dateColumn && month !== 'all'
      ? [{ column: dateColumn, op: 'between', ...monthRange(month) }]
      : [];

  const known = items.flatMap((w) => {
    if (!w.spec) return [];
    return [{ id: w.id, spec: compare ? w.spec : { ...w.spec, compare: undefined } }];
  });
  const cards = known.filter((w) => w.spec.kind === 'kpi');
  const charts = known.filter((w) => w.spec.kind !== 'kpi' && w.spec.kind !== 'table');
  const table = known.find((w) => w.spec.kind === 'table');
  const comparable = items.some((w) => w.spec?.compare);
  return (
    <div className="flex flex-col gap-4">
      {months.length > 0 ? (
        <div className="flex flex-wrap items-end gap-4">
          <Select
            label="Periode"
            className="w-56"
            value={month}
            onValueChange={setMonth}
            options={[
              { value: 'all', label: 'Semua data' },
              ...months.map((m) => ({ value: m, label: periodName(monthRange(m)) })),
            ]}
          />
          {comparable ? (
            <Toggle
              label="Bandingkan dengan periode lalu"
              checked={compare}
              onCheckedChange={setCompare}
            />
          ) : null}
        </div>
      ) : null}
      {cards.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {cards.map((w) => (
            <Kpi key={w.id} sheet={sheet} filters={filters} {...w} />
          ))}
        </div>
      ) : null}
      {charts.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {charts.map((w) => (
            <ChartWidget key={w.id} sheet={sheet} filters={filters} {...w} />
          ))}
        </div>
      ) : null}
      {known.length < items.length ? (
        <Card className="text-small text-ink-muted">
          Sebagian grafik belum bisa ditampilkan. Muat ulang halaman untuk memakai versi terbaru.
        </Card>
      ) : null}
      <SheetTable
        key={month}
        sheet={sheet}
        title={table?.spec.title ?? `Data ${sheet.name}`}
        filters={filters}
        readOnly={readOnly}
        onEditsFull={onEditsFull}
      />
    </div>
  );
}
