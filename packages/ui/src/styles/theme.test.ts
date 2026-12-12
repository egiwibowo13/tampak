import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(root, '../../../../design/tokens.json'), 'utf8'));
const themeCss = readFileSync(resolve(root, 'theme.css'), 'utf8');
const fontsCss = readFileSync(resolve(root, 'fonts.css'), 'utf8');
const indexCss = readFileSync(resolve(root, 'index.css'), 'utf8');

const block = /@theme\s*\{([\s\S]*?)\n\}/.exec(themeCss)?.[1] ?? '';
const cssVars = new Map<string, string>();
for (const m of block.matchAll(/^\s*(--[a-z0-9-]+):\s*(.+?);\s*$/gm)) {
  cssVars.set(m[1] as string, m[2] as string);
}

type TokenColor = { name: string; value: { light: string; dark: string } };
const colors = new Map<string, string>(
  (tokens.color.tokens as TokenColor[]).map((t) => [t.name, t.value.light]),
);
function resolveValue(v: string): string {
  return v.startsWith('{') ? resolveValue(colors.get(v.slice(1, -1)) as string) : v;
}

describe('theme.css matches design/tokens.json', () => {
  it('loads the @theme block that can be read', () => {
    expect(cssVars.size).toBeGreaterThan(40);
  });

  it('every light theme color is identical', () => {
    for (const [name, value] of colors) {
      expect(cssVars.get(`--color-${name}`), name).toBe(resolveValue(value));
    }
  });

  it('no color in CSS that is not in the tokens', () => {
    const known = new Set([...colors.keys()].map((n) => `--color-${n}`));
    const extra = [...cssVars.keys()].filter((k) => k.startsWith('--color-') && k !== '--color-*');
    expect(extra.filter((k) => !known.has(k))).toEqual([]);
  });

  it('radius and shadows match', () => {
    for (const r of tokens.radius.tokens) expect(cssVars.get(`--${r.name}`), r.name).toBe(r.value);
    for (const s of tokens.shadow.tokens)
      expect(cssVars.get(`--${s.name}`), s.name).toBe(s.value.light);
  });

  it('font families and text styles match', () => {
    for (const [k, v] of Object.entries(tokens.type.families)) {
      expect(cssVars.get(`--font-${k}`), k).toBe(v);
    }
    for (const g of tokens.type.groups) {
      for (const s of g.styles) {
        expect(cssVars.get(`--text-${s.name}`), s.name).toBe(s.fontSize);
        expect(cssVars.get(`--text-${s.name}--line-height`), s.name).toBe(s.lineHeight);
        expect(cssVars.get(`--text-${s.name}--font-weight`), s.name).toBe(String(s.fontWeight));
        if (s.letterSpacing) {
          expect(cssVars.get(`--text-${s.name}--letter-spacing`), s.name).toBe(s.letterSpacing);
        }
      }
    }
  });

  it('widths and breakpoints match', () => {
    const map: Record<string, string> = {
      'container-max': '--container-page',
      'content-max': '--container-content',
    };
    for (const l of tokens.layout.tokens) {
      expect(cssVars.get(map[l.name] ?? `--${l.name}`), l.name).toBe(l.value);
    }
  });

  it('does not copy the spacing block (plan 2.1 item 4)', () => {
    const spacingKeys = [...cssVars.keys()].filter((k) => k.startsWith('--spacing'));
    expect(spacingKeys).toEqual([]);
    for (const t of tokens.spacing.tokens) expect(cssVars.has(`--${t.name}`)).toBe(false);
  });

  it('all colors are used through tokens, not hex in base CSS', () => {
    // One approved exception: link hover #6e3f07.
    const hex = [...indexCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(
      (m) => m[0].toLowerCase(),
    );
    expect(hex).toEqual(['#6e3f07']);
  });
});

describe('bundled fonts', () => {
  it('no requests to third parties', () => {
    for (const content of [fontsCss, indexCss, themeCss]) {
      expect(content).not.toMatch(/https?:\/\//);
      expect(content).not.toMatch(/fonts\.googleapis|gstatic/);
    }
  });

  it('every referenced font file exists', () => {
    const url = [...fontsCss.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1] as string);
    expect(url.length).toBe(6);
    for (const u of url) expect(existsSync(resolve(root, u)), u).toBe(true);
  });

  it('Fraunces uses the file with the optical size axis', () => {
    expect(fontsCss).toMatch(/fraunces-latin-opsz-normal\.woff2/);
    expect(fontsCss).not.toMatch(/fraunces-latin-wght-normal/);
  });

  it('family names match the ones used by the tokens', () => {
    for (const name of ['Fraunces', 'Plus Jakarta Sans', 'JetBrains Mono']) {
      expect(fontsCss).toMatch(new RegExp(`font-family: ['"]${name}['"]`));
    }
  });
});
