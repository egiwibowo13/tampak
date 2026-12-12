import { LIMITS } from '@tampak/core';
import { CircleAlert, Upload } from 'lucide-react';
import { type ChangeEvent, type DragEvent, useId, useState } from 'react';
import { cn } from '../lib/cn';

export type RejectReason = 'type' | 'size' | 'count';

export type DropzoneProps = {
  /** List of accepted extensions, lowercase with the dot. */
  extensions?: string[];
  maxBytes?: number;
  onFile: (file: File) => void;
  onReject?: (reason: RejectReason, file?: File) => void;
  /** When true: no new file is accepted. */
  disabled?: boolean;
  className?: string;
};

const DEFAULT_EXTENSIONS = ['.xlsx', '.xls', '.csv'];

// Temporary local formatter. Replace it with the shared format function in packages/core when available.
function formatMb(bytes: number) {
  return (Math.round((bytes / (1024 * 1024)) * 10) / 10).toString().replace('.', ',');
}

function extensionList(extensions: string[]) {
  if (extensions.length < 2) return extensions.join('');
  return `${extensions.slice(0, -1).join(', ')}, atau ${extensions[extensions.length - 1]}`;
}

export function Dropzone({
  extensions = DEFAULT_EXTENSIONS,
  maxBytes = LIMITS.fileSize,
  onFile,
  onReject,
  disabled,
  className,
}: DropzoneProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [error, setError] = useState<string | null>(null);
  const [isOver, setIsOver] = useState(false);

  const reject = (reason: RejectReason, message: string, file?: File) => {
    setError(message);
    onReject?.(reason, file);
  };

  const check = (files: FileList | File[] | null | undefined) => {
    const list = files ? Array.from(files) : [];
    const file = list[0];
    if (!file) return;
    if (list.length > 1) {
      reject('count', 'Upload satu file saja. Pilih file yang ingin dibuat jadi dashboard.', file);
      return;
    }
    const name = file.name.toLowerCase();
    if (!extensions.some((e) => name.endsWith(e))) {
      reject(
        'type',
        `File ini bukan format yang bisa dibaca. Pilih file ${extensionList(extensions)}.`,
        file,
      );
      return;
    }
    if (file.size > maxBytes) {
      reject(
        'size',
        `File ini berukuran ${formatMb(file.size)} MB. Batas upload adalah ${formatMb(maxBytes)} MB. Kurangi isinya di Excel, lalu upload lagi.`,
        file,
      );
      return;
    }
    setError(null);
    onFile(file);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    check(e.target.files);
    // So the same file can be picked again after it is fixed.
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsOver(false);
    if (disabled) return;
    check(e.dataTransfer?.files);
  };

  return (
    <div className={className}>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsOver(true);
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={handleDrop}
        className={cn(
          'relative flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center',
          'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
          isOver ? 'border-teal bg-teal-soft' : 'border-line-strong bg-surface-000',
          error && 'border-danger',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-md bg-amber-soft text-ink"
        >
          <Upload className="size-7" strokeWidth={1.75} />
        </span>
        <strong className="text-body-lg font-bold text-ink">
          Seret file ke sini atau pilih dari perangkat
        </strong>
        <span className="text-small text-ink-muted">
          Format {extensionList(extensions)}. Maksimal {formatMb(maxBytes)} MB.
        </span>
        <span className="inline-flex min-h-11 items-center rounded-pill border border-line-strong px-5 text-label text-ink">
          Pilih file
        </span>
        <input
          id={inputId}
          type="file"
          accept={extensions.join(',')}
          disabled={disabled}
          aria-describedby={error ? errorId : undefined}
          onChange={handleChange}
          className="sr-only"
        />
      </label>
      {error ? (
        <p id={errorId} role="alert" className="mt-3 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
