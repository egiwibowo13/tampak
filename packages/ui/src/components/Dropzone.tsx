import { BATAS } from '@tampak/core';
import { CircleAlert, Upload } from 'lucide-react';
import { type ChangeEvent, type DragEvent, useId, useState } from 'react';
import { cn } from '../lib/cn';

export type AlasanTolak = 'jenis' | 'ukuran' | 'banyak';

export type DropzoneProps = {
  /** Daftar ekstensi yang diterima, huruf kecil dengan titik. */
  terima?: string[];
  maksBytes?: number;
  onFile: (file: File) => void;
  onTolak?: (alasan: AlasanTolak, file?: File) => void;
  /** Saat true: tidak menerima file baru. */
  nonaktif?: boolean;
  className?: string;
};

const TERIMA_BAWAAN = ['.xlsx', '.xls', '.csv'];

// Formatter lokal sementara. Ganti dengan fungsi format bersama di packages/core saat tersedia.
function formatMb(bytes: number) {
  return (Math.round((bytes / (1024 * 1024)) * 10) / 10).toString().replace('.', ',');
}

function daftarEkstensi(terima: string[]) {
  if (terima.length < 2) return terima.join('');
  return `${terima.slice(0, -1).join(', ')}, atau ${terima[terima.length - 1]}`;
}

export function Dropzone({
  terima = TERIMA_BAWAAN,
  maksBytes = BATAS.ukuranFile,
  onFile,
  onTolak,
  nonaktif,
  className,
}: DropzoneProps) {
  const inputId = useId();
  const galatId = `${inputId}-galat`;
  const [galat, setGalat] = useState<string | null>(null);
  const [diatas, setDiatas] = useState(false);

  const tolak = (alasan: AlasanTolak, pesan: string, file?: File) => {
    setGalat(pesan);
    onTolak?.(alasan, file);
  };

  const periksa = (files: FileList | File[] | null | undefined) => {
    const daftar = files ? Array.from(files) : [];
    const file = daftar[0];
    if (!file) return;
    if (daftar.length > 1) {
      tolak('banyak', 'Upload satu file saja. Pilih file yang ingin dibuat jadi dashboard.', file);
      return;
    }
    const nama = file.name.toLowerCase();
    if (!terima.some((e) => nama.endsWith(e))) {
      tolak(
        'jenis',
        `File ini bukan format yang bisa dibaca. Pilih file ${daftarEkstensi(terima)}.`,
        file,
      );
      return;
    }
    if (file.size > maksBytes) {
      tolak(
        'ukuran',
        `File ini berukuran ${formatMb(file.size)} MB. Batas upload adalah ${formatMb(maksBytes)} MB. Kurangi isinya di Excel, lalu upload lagi.`,
        file,
      );
      return;
    }
    setGalat(null);
    onFile(file);
  };

  const saatPilih = (e: ChangeEvent<HTMLInputElement>) => {
    periksa(e.target.files);
    // Supaya file yang sama bisa dipilih ulang setelah diperbaiki.
    e.target.value = '';
  };

  const saatLepas = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDiatas(false);
    if (nonaktif) return;
    periksa(e.dataTransfer?.files);
  };

  return (
    <div className={className}>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!nonaktif) setDiatas(true);
        }}
        onDragLeave={() => setDiatas(false)}
        onDrop={saatLepas}
        className={cn(
          'relative flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center',
          'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
          diatas ? 'border-teal bg-teal-soft' : 'border-line-strong bg-surface-000',
          galat && 'border-danger',
          nonaktif && 'cursor-not-allowed opacity-60',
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
          Format {daftarEkstensi(terima)}. Maksimal {formatMb(maksBytes)} MB.
        </span>
        <span className="inline-flex min-h-11 items-center rounded-pill border border-line-strong px-5 text-label text-ink">
          Pilih file
        </span>
        <input
          id={inputId}
          type="file"
          accept={terima.join(',')}
          disabled={nonaktif}
          aria-describedby={galat ? galatId : undefined}
          onChange={saatPilih}
          className="sr-only"
        />
      </label>
      {galat ? (
        <p id={galatId} role="alert" className="mt-3 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {galat}
        </p>
      ) : null}
    </div>
  );
}
