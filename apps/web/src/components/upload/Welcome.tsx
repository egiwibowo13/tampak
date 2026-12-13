import { Card, CardTitle, Dropzone } from '@tampak/ui';
import { Link } from '@tanstack/react-router';

/** Screen 01: shown instead of the dashboard list while there is no dashboard yet. */
export function Welcome({ onFile }: { onFile: (file: File) => void }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 md:py-8">
      <div className="text-center">
        <h1 className="m-0 font-display text-display-md md:text-display-lg">Selamat datang</h1>
        <p className="mx-auto mt-3 mb-0 max-w-md text-body-lg text-ink-muted">
          Belum ada dashboard. Upload file Excel untuk membuat yang pertama.
        </p>
      </div>
      <Card
        as="section"
        padding="lg"
        aria-labelledby="first-upload"
        className="flex flex-col gap-4"
      >
        <CardTitle id="first-upload">Upload file Excel pertamamu</CardTitle>
        <Dropzone onFile={onFile} />
      </Card>
      <p className="m-0 text-center text-small text-ink-muted">Datamu tersimpan aman di akunmu.</p>
      <p className="m-0 text-center text-small">
        Belum punya file? <Link to="/template">Pilih dari galeri template</Link>
      </p>
    </div>
  );
}
