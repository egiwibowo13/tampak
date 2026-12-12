import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type EmptyStateProps = {
  /** Lucide icon. Its size and color are set here. */
  icon: ReactNode;
  title: string;
  /** Explain what will appear here. */
  description: string;
  /** One button only. */
  actions?: ReactNode;
  className?: string;
};

export function EmptyState({ icon, title, description, actions, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-line bg-surface-000 px-6 py-12 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-md bg-amber-soft text-ink [&>svg]:size-7"
      >
        {icon}
      </span>
      <h2 className="m-0 text-title text-ink">{title}</h2>
      <p className="m-0 max-w-content text-small text-ink-muted">{description}</p>
      {actions ? <div className="mt-2">{actions}</div> : null}
    </div>
  );
}
