import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const akar = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(akar, '../../../../design/tokens.json'), 'utf8'));
const temaCss = readFileSync(resolve(akar, 'theme.css'), 'utf8');
const fontsCss = readFileSync(resolve(akar, 'fonts.css'), 'utf8');
const indexCss = readFileSync(resolve(akar, 'index.css'), 'utf8');

const blok = /@theme\s*\{([\s\S]*?)\n\}/.exec(temaCss)?.[1] ?? '';
const css = new Map<string, string>();
for (const m of blok.matchAll(/^\s*(--[a-z0-9-]+):\s*(.+?);\s*$/gm)) {
  css.set(m[1] as string, m[2] as string);
}

type TokenWarna = { name: string; value: { light: string; dark: string } };
const warna = new Map<string, string>(
  (tokens.color.tokens as TokenWarna[]).map((t) => [t.name, t.value.light]),
);
function selesaikan(v: string): string {
  return v.startsWith('{') ? selesaikan(warna.get(v.slice(1, -1)) as string) : v;
}

describe('theme.css cocok dengan design/tokens.json', () => {
  it('memuat blok @theme yang terbaca', () => {
    expect(css.size).toBeGreaterThan(40);
  });

  it('setiap warna tema Terang sama persis', () => {
    for (const [nama, nilai] of warna) {
      expect(css.get(`--color-${nama}`), nama).toBe(selesaikan(nilai));
    }
  });

  it('tidak ada warna di CSS yang tidak ada di token', () => {
    const dikenal = new Set([...warna.keys()].map((n) => `--color-${n}`));
    const lebih = [...css.keys()].filter((k) => k.startsWith('--color-') && k !== '--color-*');
    expect(lebih.filter((k) => !dikenal.has(k))).toEqual([]);
  });

  it('sudut dan bayangan sama', () => {
    for (const r of tokens.radius.tokens) expect(css.get(`--${r.name}`), r.name).toBe(r.value);
    for (const s of tokens.shadow.tokens)
      expect(css.get(`--${s.name}`), s.name).toBe(s.value.light);
  });

  it('keluarga huruf dan gaya teks sama', () => {
    for (const [k, v] of Object.entries(tokens.type.families)) {
      expect(css.get(`--font-${k}`), k).toBe(v);
    }
    for (const g of tokens.type.groups) {
      for (const s of g.styles) {
        expect(css.get(`--text-${s.name}`), s.name).toBe(s.fontSize);
        expect(css.get(`--text-${s.name}--line-height`), s.name).toBe(s.lineHeight);
        expect(css.get(`--text-${s.name}--font-weight`), s.name).toBe(String(s.fontWeight));
        if (s.letterSpacing) {
          expect(css.get(`--text-${s.name}--letter-spacing`), s.name).toBe(s.letterSpacing);
        }
      }
    }
  });

  it('lebar dan titik patah sama', () => {
    const peta: Record<string, string> = {
      'container-max': '--container-page',
      'content-max': '--container-content',
    };
    for (const l of tokens.layout.tokens) {
      expect(css.get(peta[l.name] ?? `--${l.name}`), l.name).toBe(l.value);
    }
  });

  it('tidak menyalin blok spacing (plan 2.1 nomor 4)', () => {
    const adaSpacing = [...css.keys()].filter((k) => k.startsWith('--spacing'));
    expect(adaSpacing).toEqual([]);
    for (const t of tokens.spacing.tokens) expect(css.has(`--${t.name}`)).toBe(false);
  });

  it('semua warna dipakai lewat token, bukan hex di CSS dasar', () => {
    // Satu pengecualian yang disetujui: hover tautan #6e3f07.
    const hex = [...indexCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(
      (m) => m[0].toLowerCase(),
    );
    expect(hex).toEqual(['#6e3f07']);
  });
});

describe('font dibundel', () => {
  it('tidak ada permintaan ke pihak ketiga', () => {
    for (const isi of [fontsCss, indexCss, temaCss]) {
      expect(isi).not.toMatch(/https?:\/\//);
      expect(isi).not.toMatch(/fonts\.googleapis|gstatic/);
    }
  });

  it('setiap file font yang dirujuk ada', () => {
    const url = [...fontsCss.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1] as string);
    expect(url.length).toBe(6);
    for (const u of url) expect(existsSync(resolve(akar, u)), u).toBe(true);
  });

  it('Fraunces memakai berkas dengan sumbu optical size', () => {
    expect(fontsCss).toMatch(/fraunces-latin-opsz-normal\.woff2/);
    expect(fontsCss).not.toMatch(/fraunces-latin-wght-normal/);
  });

  it('nama keluarga sama dengan yang dipakai token', () => {
    for (const nama of ['Fraunces', 'Plus Jakarta Sans', 'JetBrains Mono']) {
      expect(fontsCss).toMatch(new RegExp(`font-family: ['"]${nama}['"]`));
    }
  });
});
