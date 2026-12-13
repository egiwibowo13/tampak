import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { type EChartsCoreOption, init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';

use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);

export type ChartKind = 'line' | 'area' | 'bar' | 'bar_horizontal' | 'donut';

export type ChartProps = {
  kind: ChartKind;
  categories: string[];
  series: { name: string; values: (number | null)[] }[];
  /** Formats every number shown by the chart. */
  format: (value: number | null) => string;
  /** Short version for the axis. Defaults to `format`. */
  formatAxis?: (value: number) => string;
  /** The text version of the chart for screen readers. */
  summary: string;
};

/** Theme colors by token name, so a theme change also reaches the canvas. */
const COLORS = ['teal', 'amber', 'night', 'line-strong', 'success', 'amber-text', 'ink-muted'];

const color = (element: Element, name: string) =>
  getComputedStyle(element).getPropertyValue(`--color-${name}`).trim() || '#2a6f69';

/** Names come from the file, and ECharts renders tooltips as HTML. */
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function options(element: Element, props: ChartProps): EChartsCoreOption {
  const { kind, categories, series, format, formatAxis = format } = props;
  const ink = color(element, 'ink-muted');
  const line = color(element, 'line');
  const base = {
    color: COLORS.map((name) => color(element, name)),
    animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    textStyle: { fontFamily: getComputedStyle(element).fontFamily, color: ink },
    legend:
      series.length > 1 || kind === 'donut'
        ? { bottom: 0, type: 'scroll', textStyle: { color: ink } }
        : undefined,
  };
  const row = (marker: string, name: string, value: unknown) =>
    `${marker}${escapeHtml(name)}: <strong>${escapeHtml(format(value as number | null))}</strong>`;

  if (kind === 'donut') {
    return {
      ...base,
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (p: { marker: string; name: string; value: unknown }) =>
          row(p.marker, p.name, p.value),
      },
      series: [
        {
          type: 'pie',
          radius: ['45%', '70%'],
          center: ['50%', '45%'],
          label: { show: false },
          data: categories.map((name, i) => ({ name, value: series[0]?.values[i] ?? null })),
        },
      ],
    };
  }

  const horizontal = kind === 'bar_horizontal';
  const names = {
    type: 'category',
    data: categories,
    inverse: horizontal,
    axisLine: { lineStyle: { color: line } },
    axisTick: { show: false },
    axisLabel: { color: ink, ...(horizontal ? { width: 110, overflow: 'truncate' } : {}) },
  };
  const amounts = {
    type: 'value',
    splitLine: { lineStyle: { color: line } },
    axisLabel: { color: ink, formatter: (v: number) => formatAxis(v), hideOverlap: true },
  };
  return {
    ...base,
    grid: { left: 4, right: 12, top: 12, bottom: series.length > 1 ? 32 : 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (items: { marker: string; seriesName: string; value: unknown; name: string }[]) =>
        [
          escapeHtml(items[0]?.name ?? ''),
          ...items.map((p) => row(p.marker, p.seriesName, p.value)),
        ].join('<br>'),
    },
    xAxis: horizontal ? amounts : names,
    yAxis: horizontal ? names : amounts,
    series: series.map((s) => ({
      name: s.name,
      type: kind === 'line' || kind === 'area' ? 'line' : 'bar',
      data: s.values,
      barMaxWidth: 48,
      connectNulls: false,
      showSymbol: categories.length <= 31,
      ...(kind === 'area' ? { areaStyle: { opacity: 0.2 } } : {}),
    })),
  };
}

export function Chart(props: ChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const chart = init(element);
    chart.setOption(options(element, props));
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  });

  return <div ref={ref} role="img" aria-label={props.summary} className="h-64 w-full min-w-0" />;
}
