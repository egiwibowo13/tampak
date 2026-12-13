import { cn } from '@tampak/ui';
import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { errorMessage } from '../../lib/messages';

type Props = {
  column: string;
  /** Row number in the table as shown, starting at 1. */
  row: number;
  /** What the cell shows. */
  shown: string;
  /** What the input starts with. */
  initial: string;
  numeric: boolean;
  onSave: (typed: string) => Promise<void>;
};

/** A click turns the cell into an input. Enter or leaving it saves, Esc keeps the old value. */
export function EditableCell({ column, row, shown, initial, numeric, onSave }: Props) {
  const errorId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const editing = typed !== null;

  useEffect(() => {
    if (editing) input.current?.select();
    else if (refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [editing]);

  const close = () => {
    setTyped(null);
    setError(null);
  };

  const commit = async () => {
    if (typed === null || busy.current) return;
    if (typed === initial) return close();
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(typed);
      close();
    } catch (e) {
      refocus.current = false;
      setError(errorMessage(e));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  if (typed === null)
    return (
      <button
        ref={button}
        type="button"
        aria-label={`Ubah ${column} di baris ${row}: ${shown || 'kosong'}`}
        onClick={() => setTyped(initial)}
        className={cn(
          'block min-h-11 w-full min-w-16 cursor-text rounded-sm border border-transparent bg-transparent px-3 py-2 text-ink hover:border-line-strong',
          numeric
            ? 'text-right font-mono text-mono whitespace-nowrap'
            : 'text-left font-sans text-small',
        )}
      >
        {shown}
      </button>
    );

  return (
    <div className="flex min-w-40 flex-col gap-1">
      <input
        ref={input}
        aria-label={`${column} baris ${row}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        aria-busy={saving || undefined}
        readOnly={saving}
        inputMode={numeric ? 'decimal' : 'text'}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            refocus.current = true;
            void commit();
          }
          if (e.key === 'Escape' && !busy.current) {
            refocus.current = true;
            close();
          }
        }}
        className={cn(
          'min-h-11 w-full rounded-sm bg-surface-000 px-3 text-ink read-only:bg-surface-200',
          numeric ? 'text-right font-mono text-mono' : 'font-sans text-small',
          error ? 'border-2 border-danger' : 'border border-line-strong',
        )}
      />
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="m-0 flex items-start gap-1.5 text-[13px] leading-5 whitespace-normal text-danger"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
