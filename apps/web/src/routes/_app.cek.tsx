import { listTemplates, saveTemplate } from '@tampak/api';
import type { DetectionOverrides } from '@tampak/core';
import {
  Button,
  Card,
  Checkbox,
  cn,
  Input,
  SegmentedTabs,
  SegmentedTabsPanel,
  Stepper,
  useToast,
} from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { CustomTab } from '../components/check/CustomTab';
import { SuggestCard } from '../components/check/SuggestCard';
import { TemplateTab } from '../components/check/TemplateTab';
import { TidyView } from '../components/check/TidyView';
import { useSuggestions } from '../components/check/useSuggestions';
import {
  canRemember,
  createSheet,
  personalTemplate,
  preferTemplate,
  problemOf,
  redetect,
  type SheetState,
  type Tab,
} from '../lib/checkModel';
import { requireClient } from '../lib/client';
import { clearDraft, getDraft } from '../lib/draft';
import { type ImportStep, readTables, saveDashboard, titleOf } from '../lib/importFile';
import { errorMessage } from '../lib/messages';

export const Route = createFileRoute('/_app/cek')({
  /** `rapikan` is the sheet being cleaned up, so the browser back button leaves that view. */
  validateSearch: (search: Record<string, unknown>): { rapikan?: number } =>
    typeof search.rapikan === 'number' ? { rapikan: search.rapikan } : {},
  // The file lives in memory, so after a reload there is nothing to check.
  beforeLoad: () => {
    if (!getDraft()) throw redirect({ to: '/' });
  },
  component: CheckPage,
});

const STEPS: Record<ImportStep, string> = {
  read: 'Membaca file',
  prepare: 'Menyiapkan data',
  save: 'Menyimpan ke akunmu',
};

const INTRO: Record<Tab, { title: string; text: string }> = {
  template: {
    title: 'Pastikan datamu terbaca dengan benar',
    text: 'Cek hasil tebakan kami. Ubah yang kurang pas, lalu konfirmasi.',
  },
  custom: {
    title: 'Tentukan struktur datamu sendiri',
    text: 'Beri tahu kami arti tiap kolom. Dari situ dashboard disusun otomatis.',
  },
};

function Busy({ text }: { text: string }) {
  return (
    <p role="status" className="m-0 flex items-center gap-2 text-small">
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
      {text}
    </p>
  );
}

function CheckPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = Route.useRouteContext();
  const { rapikan } = Route.useSearch();
  const [file] = useState(() => getDraft()?.file as File);
  const [readId] = useState(() => crypto.randomUUID());
  const [edited, setEdited] = useState<SheetState[] | null>(null);
  const [active, setActive] = useState(0);
  const [step, setStep] = useState<ImportStep | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = useQuery({
    queryKey: ['check', user.id, readId],
    queryFn: async () => {
      // Without saved templates the file can still be checked.
      const [tables, saved] = await Promise.all([
        readTables(file),
        listTemplates(requireClient()).catch(() => []),
      ]);
      const title = titleOf(file.name);
      const preferred = getDraft()?.templateId;
      const sheets = tables.sheets.map((s) => createSheet(s.raw, s.table, saved, title));
      return {
        saved,
        skipped: tables.skipped,
        sheets: preferred
          ? sheets.map((s) => preferTemplate(s, preferred, sheets.length === 1))
          : sheets,
      };
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
  });

  // An answer can arrive after other choices changed, so it is applied to the latest sheets.
  const suggestions = useSuggestions((table, fn) =>
    setEdited((previous) =>
      (previous ?? read.data?.sheets ?? []).map((s) => (s.table === table ? fn(s) : s)),
    ),
  );

  const leave = async () => {
    clearDraft();
    await router.navigate({ to: '/' });
  };

  if (read.isPending)
    return (
      <>
        <h1 className="m-0 font-display text-display-md">Cek data</h1>
        <Busy text="Membaca file" />
      </>
    );
  if (read.isError)
    return (
      <>
        <h1 className="m-0 font-display text-display-md">File belum bisa dibaca</h1>
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
            {errorMessage(read.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={leave}>
            Pilih file lain
          </Button>
        </Card>
      </>
    );

  const sheets = edited ?? read.data.sheets;
  const index = Math.min(active, sheets.length - 1);
  const sheet = sheets[index] as SheetState;
  const change = (at: number, next: SheetState) =>
    setEdited(sheets.map((s, i) => (i === at ? next : s)));

  const tidied = rapikan === undefined ? undefined : sheets[rapikan];
  if (tidied && rapikan !== undefined)
    return (
      <TidyView
        sheet={tidied}
        fileName={file.name}
        onCancel={() => router.history.back()}
        onSave={(overrides: DetectionOverrides) => {
          change(rapikan, redetect(tidied, overrides, read.data.saved));
          router.history.back();
        }}
      />
    );

  const tidy = () => router.navigate({ to: '/cek', search: { rapikan: index } });
  const problems = sheets.flatMap((s) => {
    const problem = problemOf(s);
    if (!problem) return [];
    return [sheets.length > 1 ? `Sheet ${s.table.sheet_name}: ${problem}` : problem];
  });

  const confirm = async () => {
    setError(null);
    setStep('prepare');
    try {
      const id = await saveDashboard(file, sheets, setStep);
      try {
        for (const s of sheets)
          if (s.remember && canRemember(s))
            await saveTemplate(requireClient(), personalTemplate(s));
      } catch {
        toast({
          title: 'Dashboard sudah jadi, tetapi pilihan kolom belum bisa diingat.',
          tone: 'error',
        });
      }
      clearDraft();
      await router.navigate({ to: '/d/$id', params: { id } });
    } catch (e) {
      setError(errorMessage(e));
      setStep(null);
    }
  };

  const intro = INTRO[sheet.tab];
  const panel = { sheet, onChange: (next: SheetState) => change(index, next), onTidy: tidy };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Stepper steps={['Upload', 'Cek data', 'Dashboard']} current={1} />
        <span className="font-mono text-mono break-all text-ink-muted">{file.name}</span>
      </div>

      <div>
        <p className="m-0 mb-3 text-eyebrow text-amber-text">CEK DATA</p>
        <h1 className="m-0 font-display text-display-md sm:text-display-lg">{intro.title}</h1>
        <p className="m-0 mt-3 max-w-content text-body-lg text-ink-muted">{intro.text}</p>
      </div>

      {sheets.length > 1 || read.data.skipped > 0 ? (
        <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0">
          <legend className="sr-only">Sheet</legend>
          {sheets.map((s, i) => (
            <button
              key={s.table.sheet_index}
              type="button"
              aria-pressed={i === index}
              onClick={() => setActive(i)}
              className={cn(
                'min-h-11 cursor-pointer rounded-pill border px-4 font-sans text-label break-all',
                i === index
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-line bg-surface-000 text-ink',
              )}
            >
              {s.table.sheet_name}, {s.table.columns.length} kolom
            </button>
          ))}
          {read.data.skipped > 0 ? (
            <span className="text-small text-ink-muted">
              {read.data.skipped} sheet tanpa tabel tidak diikutkan.
            </span>
          ) : null}
        </fieldset>
      ) : null}

      <SegmentedTabs
        label="Cara membaca struktur data"
        value={sheet.tab}
        onValueChange={(tab) => change(index, { ...sheet, tab: tab as Tab })}
        items={[
          { value: 'template', label: 'Pakai template' },
          { value: 'custom', label: 'Struktur sendiri' },
        ].map((item) => (item.value === sheet.suggested ? { ...item, badge: 'Disarankan' } : item))}
        className="flex flex-col items-start gap-6"
      >
        <SegmentedTabsPanel value="template" className="w-full min-w-0">
          <TemplateTab {...panel} />
        </SegmentedTabsPanel>
        <SegmentedTabsPanel value="custom" className="w-full min-w-0">
          <CustomTab
            {...panel}
            assistant={<SuggestCard sheet={sheet} suggestions={suggestions} />}
          />
        </SegmentedTabsPanel>
      </SegmentedTabs>

      <div className="-mx-4 flex flex-col gap-3 border-t border-line bg-surface-000 px-4 py-4 md:sticky md:bottom-0 md:z-10">
        {problems.length > 0 || error ? (
          <ul role="alert" className="m-0 flex list-none flex-col gap-1 p-0 text-small text-danger">
            {[...(error ? [error] : []), ...problems].map((message) => (
              <li key={message} className="flex items-start gap-2">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
                {message}
              </li>
            ))}
          </ul>
        ) : null}
        {step ? <Busy text={STEPS[step]} /> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {canRemember(sheet) ? (
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <Checkbox
                label={
                  sheet.tab === 'template'
                    ? 'Ingat pencocokan ini untuk upload berikutnya'
                    : 'Simpan sebagai template pribadi'
                }
                checked={sheet.remember}
                onCheckedChange={(remember) => change(index, { ...sheet, remember })}
              />
              {sheet.tab === 'custom' && sheet.remember ? (
                <Input
                  label="Nama template"
                  hideLabel
                  className="w-56"
                  maxLength={80}
                  value={sheet.templateName}
                  onChange={(e) => change(index, { ...sheet, templateName: e.target.value })}
                />
              ) : null}
            </div>
          ) : (
            <p className="m-0 text-small text-ink-muted">
              Perubahan baris judul dan area hanya dipakai untuk upload ini.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={step !== null} onClick={leave}>
              Kembali
            </Button>
            <Button
              onClick={confirm}
              disabled={problems.length > 0}
              loading={step !== null}
              loadingText="Membuat dashboard"
            >
              Konfirmasi dan buat dashboard
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
