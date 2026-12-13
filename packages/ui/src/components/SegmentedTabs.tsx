import { Tabs } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Badge } from './Badge';

export type SegmentedTabItem = {
  value: string;
  label: string;
  /** Small marker next to the label, for example "Disarankan". */
  badge?: string;
};

export type SegmentedTabsProps = {
  items: SegmentedTabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** Name of the tab group for screen readers. */
  label: string;
  /** Panel content. Use SegmentedTabsPanel for each panel. */
  children?: ReactNode;
  className?: string;
};

export function SegmentedTabs({
  items,
  value,
  onValueChange,
  label,
  children,
  className,
}: SegmentedTabsProps) {
  return (
    <Tabs.Root value={value} onValueChange={onValueChange} className={className}>
      <Tabs.List
        aria-label={label}
        className="grid w-full grid-cols-2 gap-1 rounded-pill bg-surface-200 p-1 sm:inline-flex sm:w-auto"
      >
        {items.map((item) => (
          <Tabs.Trigger
            key={item.value}
            value={item.value}
            className={cn(
              'inline-flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-x-2 rounded-pill px-3 py-1 text-center sm:flex-nowrap sm:px-4.5 border-0 bg-transparent font-sans text-label text-ink',
              'data-[state=active]:bg-surface-000 data-[state=active]:shadow-sm',
            )}
          >
            {item.label}
            {item.badge ? (
              <Badge variant="highlight" className="px-2 py-0 text-[11px] font-bold">
                {item.badge}
              </Badge>
            ) : null}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {children}
    </Tabs.Root>
  );
}

export const SegmentedTabsPanel = Tabs.Content;
