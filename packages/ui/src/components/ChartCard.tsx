import { type ReactNode, useId } from 'react';
import { cn } from '../lib/cn';
import { Card } from './Card';

export type ChartCardProps = {
  title: string;
  /** Such as the unit of the numbers. */
  note?: string | undefined;
  children: ReactNode;
  className?: string;
};

export function ChartCard({ title, note, children, className }: ChartCardProps) {
  const id = useId();
  return (
    <Card
      as="section"
      aria-labelledby={id}
      className={cn('flex min-w-0 flex-col gap-4', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="m-0 text-body-lg font-bold text-ink">
          {title}
        </h2>
        {note ? <span className="text-[13px] text-ink-muted">{note}</span> : null}
      </div>
      {children}
    </Card>
  );
}
