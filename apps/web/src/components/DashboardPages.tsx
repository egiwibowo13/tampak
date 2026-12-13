import type { Dashboard } from '@tampak/api';
import { SegmentedTabs, SegmentedTabsPanel } from '@tampak/ui';
import { useState } from 'react';
import { Widgets } from './Widgets';

type Props = {
  sheets: Dashboard['sheets'];
  pages: Dashboard['pages'];
  /** Why the data cannot be changed here. Without it the tables are editable. */
  readOnly?: string;
  onEditsFull?: () => void;
};

/** One dashboard page at a time, with tabs when there is more than one. */
export function DashboardPages({ sheets, pages, readOnly, onEditsFull }: Props) {
  const [pageId, setPageId] = useState<string>();
  const active = pages.find((p) => p.id === pageId) ?? pages[0];
  const sheet = sheets.find((s) => s.id === active?.sheet_id);
  if (!active || !sheet) return null;
  const widgets = (
    <Widgets
      key={active.id}
      sheet={sheet}
      items={active.widgets}
      readOnly={readOnly}
      onEditsFull={onEditsFull}
    />
  );
  if (pages.length === 1) return widgets;
  return (
    <SegmentedTabs
      label="Sheet"
      items={pages.map((p) => ({ value: p.id, label: p.title }))}
      value={active.id}
      onValueChange={setPageId}
    >
      <SegmentedTabsPanel value={active.id} className="mt-4">
        {widgets}
      </SegmentedTabsPanel>
    </SegmentedTabs>
  );
}
