import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(process.cwd(), 'src/styles/main.css'), 'utf8');

function tokens(block: string): Record<string, string> {
  const t: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) t[m[1]!] = m[2]!;
  return t;
}
const lightBlock = /:root\s*\{([^}]*)\}/.exec(css)![1]!;
const darkBlock = /prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)![1]!;
const light = tokens(lightBlock);
const dark = { ...light, ...tokens(darkBlock) };

function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

// [Vordergrund, Hintergrund] – Text >= 4.5:1
const TEXT_PAIRS: [string, string][] = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'low-bg'],
  ['muted', 'bg'], ['muted', 'surface'], ['muted', 'warn-bg'], ['muted', 'low-bg'],
  ['accent-text', 'bg'], ['accent-text', 'surface'],
  ['err', 'err-bg'], ['err', 'bg'],
  ['btn-fg', 'btn-bg'], ['bg', 'text'], // .btn / .btn-primary
  ['btn-hover-fg', 'btn-hover-bg'], // Hover: schwarz auf Grün
  ['btn-off-fg', 'btn-off-bg'], // deaktivierter Button
];

describe.each([['hell', light], ['dunkel', dark]] as const)('Farbkontrast WCAG AA (%s)', (_n, t) => {
  it.each(TEXT_PAIRS)('%s auf %s >= 4.5:1', (fg, bg) => {
    expect(t[fg], `Token --${fg}`).toBeTruthy();
    expect(t[bg], `Token --${bg}`).toBeTruthy();
    expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it('Rahmen/Fokus >= 3:1 (Nicht-Text)', () => {
    expect(ratio(t.rule!, t.bg!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t.focus!, t.bg!)).toBeGreaterThanOrEqual(3);
  });
});

describe('Button-CSS', () => {
  it('animiert die Textfarbe nicht (keine Grau-auf-Grün-Zwischenstufe)', () => {
    const btn = /\.btn \{([^}]*)\}/.exec(css)![1]!;
    expect(btn).not.toMatch(/transition:[^;]*(?<![-\w])color\b/);
  });
  it('deaktivierte Buttons nutzen keine Transparenz', () => {
    expect(/\.btn:disabled[^{]*\{([^}]*)\}/.exec(css)![1]).not.toMatch(/opacity:\s*\.\d/);
  });
});
