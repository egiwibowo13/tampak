import { cn } from '@tampak/ui';
import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export function ErrorNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn('m-0 flex items-start gap-2 text-small text-danger', className)}>
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function Loading({ text }: { text: string }) {
  return (
    <p role="status" className="m-0 text-small text-ink-muted">
      {text}
    </p>
  );
}

export function PageTitle({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="m-0 font-display text-display-md sm:text-display-lg">{title}</h1>
      <p className="m-0 mt-3 max-w-content text-body-lg text-ink-muted">{text}</p>
    </div>
  );
}
