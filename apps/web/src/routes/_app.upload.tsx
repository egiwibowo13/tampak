import { Dropzone } from '@tampak/ui';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { CircleAlert, Info, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FileSummaryCard } from '../components/upload/FileSummaryCard';
import { type FileSummary, summarizeSheets } from '../components/upload/summary';
import { clearDraft, getDraft, setDraft } from '../lib/draft';
import { errorMessage } from '../lib/messages';
import { readExcel } from '../lib/workers';

export const Route = createFileRoute('/_app/upload')({ component: UploadPage });

type Reading =
  | { status: 'reading' }
  | { status: 'done'; summary: FileSummary }
  | { status: 'failed'; message: string };

function UploadPage() {
  const router = useRouter();
  // A file may already be picked on the start screen, or the user came back from the check screen.
  const [file, setFile] = useState(() => getDraft()?.file ?? null);
  const [reading, setReading] = useState<Reading>({ status: 'reading' });

  useEffect(() => {
    if (!file) return;
    let stale = false;
    setReading({ status: 'reading' });
    readExcel(file)
      .then((sheets) => {
        if (!stale) setReading({ status: 'done', summary: summarizeSheets(sheets) });
      })
      .catch((e: unknown) => {
        if (!stale) setReading({ status: 'failed', message: errorMessage(e) });
      });
    return () => {
      stale = true;
    };
  }, [file]);

  const pick = (next: File) => {
    clearDraft();
    setReading({ status: 'reading' });
    setFile(next);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 md:py-8">
      <div>
        <p className="m-0 mb-3 text-eyebrow text-amber-text uppercase">Dashboard baru</p>
        <h1 className="m-0 font-display text-display-md md:text-display-lg">
          Upload file Excel kamu
        </h1>
        <p className="mt-3 mb-0 text-body-lg text-ink-muted">
          Kami baca setiap sheet, lalu menyusun dashboard dari isinya.
        </p>
      </div>

      <Dropzone onFile={pick} disabled={file !== null && reading.status === 'reading'} />

      {/* Always mounted, so screen readers hear the text when it changes. */}
      <p aria-live="polite" className="m-0 flex items-center gap-2 text-small empty:hidden">
        {file && reading.status === 'reading' ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="size-5 animate-spin motion-reduce:animate-none"
            />
            Membaca file {file.name}
          </>
        ) : null}
        {reading.status === 'done' ? <span className="sr-only">File selesai dibaca</span> : null}
      </p>

      {file && reading.status === 'failed' ? (
        <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          <span className="min-w-0 break-words">
            <span className="font-mono text-mono">{file.name}</span>: {reading.message}
          </span>
        </p>
      ) : null}

      {file && reading.status === 'done' ? (
        <FileSummaryCard
          file={file}
          summary={reading.summary}
          onContinue={() => {
            setDraft({ file });
            void router.navigate({ to: '/cek' });
          }}
        />
      ) : null}

      <div className="flex items-start gap-3 rounded-lg bg-teal-soft px-5 py-4 text-small">
        <Info aria-hidden="true" className="mt-0.5 size-5 flex-none text-teal" />
        <span>
          Di langkah berikutnya kamu melihat hasil bacaan kami. Di sana kamu bisa memilih template
          atau mengatur kolom sendiri.
        </span>
      </div>
    </div>
  );
}
