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

const COLUMN_TEMPLATE = [
  { value: 'date', label: 'Tanggal' },
  { value: 'product', label: 'Produk' },
  { value: 'qty', label: 'Qty' },
  { value: 'price', label: 'Harga' },
  { value: 'total', label: 'Total' },
  { value: 'ignore', label: 'Abaikan kolom' },
];

// apps/web does not have lucide-react yet, so this example uses SVG directly.
function IconDashboard() {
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 border-b border-line pb-2 text-heading">{title}</h2>
      {children}
    </section>
  );
}

export default function ComponentsShowcase() {
  const show = useToast();
  const [tab, setTab] = useState('template');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [column, setColumn] = useState('total');
  const [active, setActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<string | null>(null);

  const save = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      show({ title: 'Pengaturan tersimpan', tone: 'success' });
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

      <Section title="Huruf">
        <div className="flex flex-col gap-2">
          <p className="m-0 font-display text-display-xl">Terangi jalan bisnismu</p>
          <p className="m-0 font-display text-display-lg">Produk untuk tiap industri</p>
          <p className="m-0 text-heading">Audit teknis</p>
          <p className="m-0 text-title">Excel jadi dashboard</p>
          <p className="m-0 text-body">Teks bacaan utama untuk paragraf biasa.</p>
          <p className="m-0 font-mono text-mono">laporan_toko_nov.xlsx · Rp 1.500.000</p>
        </div>
      </Section>

      <Section title="Button">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Konfirmasi dan buat dashboard</Button>
          <Button variant="secondary">Kembali</Button>
          <Button variant="danger" size="sm">
            Hapus API key
          </Button>
          <Button size="sm" variant="secondary">
            Pilih file
          </Button>
          <Button disabled>Nonaktif</Button>
          <Button loading={loading} onClick={save}>
            Simpan dan tes
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-night p-5">
          <Button variant="amber" size="sm">
            Atur API key
          </Button>
          <Button variant="amber">Upload file Excel</Button>
          <Button variant="amber" disabled>
            Nonaktif
          </Button>
        </div>
      </Section>

      <Section title="Badge dan StatusPill">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">3 cocok otomatis</Badge>
          <Badge variant="highlight">1 perlu dicek</Badge>
          <Badge>1 belum dipilih</Badge>
          <Badge variant="amber">API key</Badge>
          <Badge variant="success">Siap dibuat</Badge>
          <Badge variant="danger">Gagal dibaca</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status="success">Terhubung</StatusPill>
          <StatusPill status="attention">Perlu dicek</StatusPill>
          <StatusPill status="error">Key tidak dikenali</StatusPill>
          <StatusPill status="neutral">Belum terhubung</StatusPill>
        </div>
      </Section>

      <Section title="Stepper">
        <div className="flex flex-col gap-4">
          <Stepper steps={['Upload', 'Cek data', 'Dashboard']} current={0} />
          <Stepper steps={['Upload', 'Cek data', 'Dashboard']} current={1} />
          <Stepper steps={['Upload', 'Cek data', 'Dashboard']} current={2} />
        </div>
      </Section>

      <Section title="SegmentedTabs">
        <SegmentedTabs
          label="Cara membaca struktur data"
          value={tab}
          onValueChange={setTab}
          items={[
            { value: 'template', label: 'Pakai template', badge: 'Disarankan' },
            { value: 'struktur', label: 'Struktur sendiri' },
          ]}
        />
      </Section>

      <Section title="Input, Select, Checkbox, Toggle">
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label="Tempel API key"
            type="password"
            mono
            placeholder="Contoh: sk-ant-api03-..."
            hint="Mendukung Anthropic, OpenAI, Gemini, DeepSeek, dan GLM."
          />
          <Input
            label="Tempel API key"
            mono
            defaultValue="abc123"
            error="Format key belum dikenali. Pilih penyedia secara manual."
          />
          <Input label="Nama dashboard" placeholder="Contoh: Laporan toko November" />
          <Select
            label="Kolom template untuk Nilai"
            options={COLUMN_TEMPLATE}
            value={column}
            onValueChange={setColumn}
            tone="attention"
            hint="Mungkin Harga atau Total. Pilih yang benar."
          />
          <Select label="Penyedia" options={COLUMN_TEMPLATE} placeholder="Deteksi otomatis" />
          <Checkbox label="Ingat pencocokan ini untuk upload berikutnya" defaultChecked />
          <Checkbox label="Penjualan" />
          <Toggle label="Ringkasan laporan" checked={active} onCheckedChange={setActive} />
          <Toggle label="Tanya data" disabled />
        </div>
      </Section>

      <Section title="Dropzone">
        <Dropzone onFile={(f) => setFile(f.name)} />
        {file ? <p className="m-0 font-mono text-mono">File dipilih: {file}</p> : null}
      </Section>

      <Section title="Card dan RoleBadge">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardTitle>Penjualan harian</CardTitle>
            <p className="m-0 mt-1 text-small text-ink-muted">Kolom cocok 4 dari 5.</p>
          </Card>
          <Card tone="night" className="flex flex-col gap-2">
            <strong>Petakan dengan AI</strong>
            <p className="m-0 text-small text-on-night-muted">
              Opsional, untuk file yang susunannya tidak biasa.
            </p>
          </Card>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <RoleBadge columnRole="time" showName />
          <RoleBadge columnRole="category" showName />
          <RoleBadge columnRole="value" showName />
          <RoleBadge columnRole="key" showName />
          <RoleBadge columnRole="ignore" showName />
        </div>
      </Section>

      <Section title="Table">
        <Card padding="none" className="overflow-hidden">
          <Table label="Pencocokan kolom" minWidth={720}>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Kolom di Excel</TableHeaderCell>
                <TableHeaderCell>Contoh isi</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell align="right">Total</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell mono>Tgl</TableCell>
                <TableCell className="text-ink-muted">01/11/2026, 02/11/2026</TableCell>
                <TableCell>
                  <StatusPill status="success">Cocok otomatis</StatusPill>
                </TableCell>
                <TableCell align="right" mono>
                  Rp 980.000
                </TableCell>
              </TableRow>
              <TableRow attention>
                <TableCell mono>Nilai</TableCell>
                <TableCell className="text-ink-muted">Rp 980.000, Rp 330.000</TableCell>
                <TableCell>
                  <StatusPill status="attention">Perlu dicek</StatusPill>
                </TableCell>
                <TableCell align="right" mono>
                  Rp 330.000
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>
      </Section>

      <Section title="EmptyState">
        <EmptyState
          icon={<IconDashboard />}
          title="Belum ada dashboard"
          description="Dashboard yang kamu buat akan muncul di sini. Upload file Excel untuk membuat yang pertama."
          actions={<Button>Upload file Excel</Button>}
        />
      </Section>

      <Section title="SettingsLayout">
        <div className="rounded-lg border border-line">
          <SettingsLayout
            menuTitle="Pengaturan"
            current="ai"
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
      </Section>

      <Section title="Dialog dan Toast">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>
            Buka dialog
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              show({
                title: 'Dashboard dibuat',
                description: 'Kamu bisa membukanya sekarang.',
                tone: 'success',
              })
            }
          >
            Toast berhasil
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              show({
                title: 'Upload terputus',
                description: 'Periksa koneksi internet, lalu coba lagi.',
                tone: 'error',
              })
            }
          >
            Toast galat
          </Button>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title="Hapus API key"
          description="AI tidak akan aktif sampai kamu menempel API key yang baru."
          actions={
            <>
              <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                Batal
              </Button>
              <Button variant="danger" onClick={() => setDialogOpen(false)}>
                Hapus API key
              </Button>
            </>
          }
        />
      </Section>
    </div>
  );
}
