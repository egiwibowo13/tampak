import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { cn } from '../lib/cn';
import { Card } from './Card';

export type KpiCardProps = {
  label: string;
  value: string;
  /** Already formatted, such as `Naik 12% dari Oktober 2026`. */
  trend?: string | undefined;
  /** The arrow next to the trend. The text itself says the direction. */
  direction?: 'up' | 'down' | 'flat' | undefined;
  className?: string;
};

const ICONS = { up: ArrowUp, down: ArrowDown, flat: Minus };

export function KpiCard({ label, value, trend, direction, className }: KpiCardProps) {
  const Icon = direction ? ICONS[direction] : null;
  return (
    <Card className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-small text-ink-muted">{label}</span>
      <span className="font-mono text-[26px] leading-[34px] font-medium break-words">{value}</span>
      {trend ? (
        <span className="flex items-start gap-1 text-[13px] leading-5 font-semibold text-teal">
          {Icon ? <Icon aria-hidden="true" className="mt-0.5 size-4 flex-none" /> : null}
          {trend}
        </span>
      ) : null}
    </Card>
  );
}
