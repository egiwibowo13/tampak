import { suggestStructure } from '@tampak/api';
import type { Column, DetectionResult } from '@tampak/core';
import { useState } from 'react';
import { applySuggestions, type SheetState } from '../../lib/checkModel';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';

export type SuggestState =
  | { status: 'pending' }
  | { status: 'error'; message: string }
  | { status: 'done'; before: Column[] };

/** Changes the sheet that has this table. Nothing happens when the table was detected again. */
type Update = (table: DetectionResult, fn: (sheet: SheetState) => SheetState) => void;

/**
 * Lives on the check page, so a request goes on while the user looks at another sheet or tab. It is
 * kept per detected table: cleaning up a table gives a new one, which starts fresh.
 */
export function useSuggestions(update: Update) {
  const [states, setStates] = useState(() => new Map<DetectionResult, SuggestState>());
  const set = (table: DetectionResult, state: SuggestState | null) =>
    setStates((previous) => {
      const next = new Map(previous);
      if (state) next.set(table, state);
      else next.delete(table);
      return next;
    });

  return {
    of: (sheet: SheetState) => states.get(sheet.table),
    run: async (sheet: SheetState) => {
      const { table } = sheet;
      set(table, { status: 'pending' });
      try {
        const found = await suggestStructure(requireClient(), {
          columns: table.columns.map((c) => ({
            id: c.id,
            name: c.original_name || c.display_name,
          })),
          rows: table.rows,
        });
        update(table, (latest) => {
          set(table, { status: 'done', before: latest.columns });
          return applySuggestions(latest, found);
        });
      } catch (e) {
        set(table, { status: 'error', message: errorMessage(e) });
      }
    },
    undo: (sheet: SheetState) => {
      const state = states.get(sheet.table);
      if (state?.status !== 'done') return;
      update(sheet.table, (latest) => ({ ...latest, columns: state.before }));
      set(sheet.table, null);
    },
  };
}
