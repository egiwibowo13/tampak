import { PASSWORD_MIN_LENGTH, signIn, signUp } from '@tampak/api';
import { Button, Card, Input } from '@tampak/ui';
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router';
import { CircleAlert } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { requireClient } from '../lib/client';
import { errorMessage } from '../lib/messages';
import { currentUser } from '../lib/offline';

export const Route = createFileRoute('/masuk')({
  beforeLoad: async () => {
    if (await currentUser()) throw redirect({ to: '/' });
  },
  component: SignInPage,
});

function SignInPage() {
  const router = useRouter();
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = { email: String(form.get('email')), password: String(form.get('password')) };
    setBusy(true);
    setError(null);
    try {
      await (isNew ? signUp : signIn)(requireClient(), input);
      await router.navigate({ to: '/' });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-12">
      <div className="text-center">
        <p className="m-0 font-display text-title">Tampak</p>
        <h1 className="m-0 mt-4 font-display text-display-lg">{isNew ? 'Daftar' : 'Masuk'}</h1>
        <p className="m-0 mt-2 text-small text-ink-muted">
          Upload file Excel, lalu lihat datanya di dashboard.
        </p>
      </div>
      <Card padding="lg">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input label="Email" name="email" type="email" autoComplete="email" required />
          <Input
            label="Kata sandi"
            name="password"
            type="password"
            autoComplete={isNew ? 'new-password' : 'current-password'}
            required
            {...(isNew
              ? {
                  minLength: PASSWORD_MIN_LENGTH,
                  hint: `Minimal ${PASSWORD_MIN_LENGTH} karakter. Catat baik baik, kata sandi yang lupa belum bisa dipulihkan.`,
                }
              : {})}
          />
          {error ? (
            <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
              {error}
            </p>
          ) : null}
          <Button type="submit" loading={busy}>
            {isNew ? 'Daftar' : 'Masuk'}
          </Button>
        </form>
      </Card>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          setIsNew(!isNew);
          setError(null);
        }}
      >
        {isNew ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}
      </Button>
      <p className="m-0 text-center text-small">
        <Link to="/demo" className="inline-flex min-h-11 items-center">
          Coba demo tanpa daftar
        </Link>
      </p>
      <p className="m-0 text-center text-small text-ink-muted">Datamu tersimpan aman di akunmu.</p>
    </main>
  );
}
