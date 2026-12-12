import {
  Badge,
  Button,
  Card,
  CardTitle,
  Checkbox,
  Dialog,
  Dropzone,
  EmptyState,
  Input,
  RoleBadge,
  SegmentedTabs,
  Select,
  SettingsLayout,
  StatusPill,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Toggle,
  useToast,
} from '@tampak/ui';
import { type ReactNode, useState } from 'react';

const KOLOM_TEMPLATE = [
  { value: 'tanggal', label: 'Tanggal' },
  { value: 'produk', label: 'Produk' },
  { value: 'qty', label: 'Qty' },
  { value: 'harga', label: 'Harga' },
  { value: 'total', label: 'Total' },
  { value: 'abaikan', label: 'Abaikan kolom' },
];

// apps/web belum punya lucide-react, jadi contoh ini memakai SVG langsung.
function IkonDashboard() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

function Bagian({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 border-b border-line pb-2 text-heading">{judul}</h2>
      {children}
    </section>
  );
}

export default function KomponenContoh() {
  const tampilkan = useToast();
  const [tab, setTab] = useState('template');
  const [dialog, setDialog] = useState(false);
  const [kolom, setKolom] = useState('total');
  const [aktif, setAktif] = useState(true);
  const [memuat, setMemuat] = useState(false);
  const [file, setFile] = useState<string | null>(null);

  const simpan = () => {
    setMemuat(true);
    setTimeout(() => {
      setMemuat(false);
      tampilkan({ judul: 'Pengaturan tersimpan', nada: 'sukses' });
    }, 1500);
  };

  return (
    <div className="mx-auto flex max-w-page flex-col gap-12 px-5 py-12 md:px-8">
      <header>
        <p className="m-0 mb-3 text-eyebrow text-amber-text uppercase">Hanya untuk pengembangan</p>
        <h1 className="m-0 font-display text-display-md md:text-display-lg">Contoh komponen</h1>
        <p className="m-0 mt-3 max-w-content text-body-lg text-ink-muted">
          Semua komponen dasar di satu halaman untuk ditinjau. Halaman ini tidak ikut di build
          produksi.
        </p>
      </header>

      <Bagian judul="Huruf">
        <div className="flex flex-col gap-2">
          <p className="m-0 font-display text-display-xl">Terangi jalan bisnismu</p>
          <p className="m-0 font-display text-display-lg">Produk untuk tiap industri</p>
          <p className="m-0 text-heading">Audit teknis</p>
          <p className="m-0 text-title">Excel jadi dashboard</p>
          <p className="m-0 text-body">Teks bacaan utama untuk paragraf biasa.</p>
          <p className="m-0 font-mono text-mono">laporan_toko_nov.xlsx · Rp 1.500.000</p>
        </div>
      </Bagian>

      <Bagian judul="Button">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Konfirmasi dan buat dashboard</Button>
          <Button varian="sekunder">Kembali</Button>
          <Button varian="bahaya" ukuran="sm">
            Hapus API key
          </Button>
          <Button ukuran="sm" varian="sekunder">
            Pilih file
          </Button>
          <Button disabled>Nonaktif</Button>
          <Button memuat={memuat} onClick={simpan}>
            Simpan dan tes
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-night p-5">
          <Button varian="amber" ukuran="sm">
            Atur API key
          </Button>
          <Button varian="amber">Upload file Excel</Button>
          <Button varian="amber" disabled>
            Nonaktif
          </Button>
        </div>
      </Bagian>

      <Bagian judul="Badge dan StatusPill">
        <div className="flex flex-wrap items-center gap-2">
          <Badge varian="info">3 cocok otomatis</Badge>
          <Badge varian="sorot">1 perlu dicek</Badge>
          <Badge>1 belum dipilih</Badge>
          <Badge varian="amber">API key</Badge>
          <Badge varian="sukses">Siap dibuat</Badge>
          <Badge varian="bahaya">Gagal dibaca</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status="sukses">Terhubung</StatusPill>
          <StatusPill status="perhatian">Perlu dicek</StatusPill>
          <StatusPill status="galat">Key tidak dikenali</StatusPill>
          <StatusPill status="netral">Belum terhubung</StatusPill>
        </div>
      </Bagian>

      <Bagian judul="Stepper">
        <div className="flex flex-col gap-4">
          <Stepper langkah={['Upload', 'Cek data', 'Dashboard']} aktif={0} />
          <Stepper langkah={['Upload', 'Cek data', 'Dashboard']} aktif={1} />
          <Stepper langkah={['Upload', 'Cek data', 'Dashboard']} aktif={2} />
        </div>
      </Bagian>

      <Bagian judul="SegmentedTabs">
        <SegmentedTabs
          label="Cara membaca struktur data"
          value={tab}
          onValueChange={setTab}
          items={[
            { value: 'template', label: 'Pakai template', badge: 'Disarankan' },
            { value: 'struktur', label: 'Struktur sendiri' },
          ]}
        />
      </Bagian>

      <Bagian judul="Input, Select, Checkbox, Toggle">
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label="Tempel API key"
            type="password"
            mono
            placeholder="Contoh: sk-ant-api03-..."
            petunjuk="Mendukung Anthropic, OpenAI, Gemini, DeepSeek, dan GLM."
          />
          <Input
            label="Tempel API key"
            mono
            defaultValue="abc123"
            galat="Format key belum dikenali. Pilih penyedia secara manual."
          />
          <Input label="Nama dashboard" placeholder="Contoh: Laporan toko November" />
          <Select
            label="Kolom template untuk Nilai"
            options={KOLOM_TEMPLATE}
            value={kolom}
            onValueChange={setKolom}
            nada="perhatian"
            petunjuk="Mungkin Harga atau Total. Pilih yang benar."
          />
          <Select label="Penyedia" options={KOLOM_TEMPLATE} placeholder="Deteksi otomatis" />
          <Checkbox label="Ingat pencocokan ini untuk upload berikutnya" defaultChecked />
          <Checkbox label="Penjualan" />
          <Toggle label="Ringkasan laporan" checked={aktif} onCheckedChange={setAktif} />
          <Toggle label="Tanya data" disabled />
        </div>
      </Bagian>

      <Bagian judul="Dropzone">
        <Dropzone onFile={(f) => setFile(f.name)} />
        {file ? <p className="m-0 font-mono text-mono">File dipilih: {file}</p> : null}
      </Bagian>

      <Bagian judul="Card dan RoleBadge">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardTitle>Penjualan harian</CardTitle>
            <p className="m-0 mt-1 text-small text-ink-muted">Kolom cocok 4 dari 5.</p>
          </Card>
          <Card nada="malam" className="flex flex-col gap-2">
            <strong>Petakan dengan AI</strong>
            <p className="m-0 text-small text-on-night-muted">
              Opsional, untuk file yang susunannya tidak biasa.
            </p>
          </Card>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <RoleBadge peran="waktu" tampilkanNama />
          <RoleBadge peran="kategori" tampilkanNama />
          <RoleBadge peran="nilai" tampilkanNama />
          <RoleBadge peran="kunci" tampilkanNama />
          <RoleBadge peran="abaikan" tampilkanNama />
        </div>
      </Bagian>

      <Bagian judul="Table">
        <Card isi="tanpa" className="overflow-hidden">
          <Table label="Pencocokan kolom" lebarMin={720}>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Kolom di Excel</TableHeaderCell>
                <TableHeaderCell>Contoh isi</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell rata="kanan">Total</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell mono>Tgl</TableCell>
                <TableCell className="text-ink-muted">01/11/2026, 02/11/2026</TableCell>
                <TableCell>
                  <StatusPill status="sukses">Cocok otomatis</StatusPill>
                </TableCell>
                <TableCell rata="kanan" mono>
                  Rp 980.000
                </TableCell>
              </TableRow>
              <TableRow perhatian>
                <TableCell mono>Nilai</TableCell>
                <TableCell className="text-ink-muted">Rp 980.000, Rp 330.000</TableCell>
                <TableCell>
                  <StatusPill status="perhatian">Perlu dicek</StatusPill>
                </TableCell>
                <TableCell rata="kanan" mono>
                  Rp 330.000
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>
      </Bagian>

      <Bagian judul="EmptyState">
        <EmptyState
          ikon={<IkonDashboard />}
          judul="Belum ada dashboard"
          deskripsi="Dashboard yang kamu buat akan muncul di sini. Upload file Excel untuk membuat yang pertama."
          aksi={<Button>Upload file Excel</Button>}
        />
      </Bagian>

      <Bagian judul="SettingsLayout">
        <div className="rounded-lg border border-line">
          <SettingsLayout
            judulMenu="Pengaturan"
            aktif="ai"
            items={[
              { id: 'ai', label: 'AI', href: '#ai' },
              { id: 'template', label: 'Template', href: '#template' },
              { id: 'tentang', label: 'Tentang', href: '#tentang' },
            ]}
          >
            <h3 className="m-0 font-display text-display-md">Hubungkan AI</h3>
            <p className="m-0 text-body-lg text-ink-muted">
              Tempel API key milikmu. Kami kenali penyedianya.
            </p>
          </SettingsLayout>
        </div>
      </Bagian>

      <Bagian judul="Dialog dan Toast">
        <div className="flex flex-wrap gap-3">
          <Button varian="sekunder" onClick={() => setDialog(true)}>
            Buka dialog
          </Button>
          <Button
            varian="sekunder"
            onClick={() =>
              tampilkan({
                judul: 'Dashboard dibuat',
                deskripsi: 'Kamu bisa membukanya sekarang.',
                nada: 'sukses',
              })
            }
          >
            Toast berhasil
          </Button>
          <Button
            varian="sekunder"
            onClick={() =>
              tampilkan({
                judul: 'Upload terputus',
                deskripsi: 'Periksa koneksi internet, lalu coba lagi.',
                nada: 'galat',
              })
            }
          >
            Toast galat
          </Button>
        </div>
        <Dialog
          open={dialog}
          onOpenChange={setDialog}
          judul="Hapus API key"
          deskripsi="AI tidak akan aktif sampai kamu menempel API key yang baru."
          aksi={
            <>
              <Button varian="sekunder" onClick={() => setDialog(false)}>
                Batal
              </Button>
              <Button varian="bahaya" onClick={() => setDialog(false)}>
                Hapus API key
              </Button>
            </>
          }
        />
      </Bagian>
    </div>
  );
}
