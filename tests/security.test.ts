import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { connectHostsFrom } from '../vite.config';

const root = process.cwd();
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(f)) out.push(p);
  }
  return out;
}

describe('Gefährliche APIs', () => {
  const FORBIDDEN = /\b(eval\s*\(|new Function\b|document\.write\b|insertAdjacentHTML|outerHTML\s*=|srcdoc|createContextualFragment)/;
  it('src/ verwendet kein eval/new Function/document.write/insertAdjacentHTML', () => {
    for (const f of walk(join(root, 'src'))) {
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
      // das Bookmarklet liest outerHTML (nur lesen), schreibt nie
      expect(FORBIDDEN.test(code), f).toBe(false);
    }
  });
  it('innerHTML wird nur in static-page.ts (statische Build-Texte) gesetzt', () => {
    const users = walk(join(root, 'src')).filter((f) => /\.innerHTML\s*=/.test(readFileSync(f, 'utf8')));
    expect(users.map((f) => f.replace(root + '/', ''))).toEqual(['src/ui/static-page.ts']);
  });
});

describe('CSP wird aus proxies.ts abgeleitet', () => {
  const hosts = connectHostsFrom(readFileSync(join(root, 'src/metadata/proxies.ts'), 'utf8'));
  it('enthält alle Dienste', () => {
    for (const h of ['api.allorigins.win', 'api.microlink.io', 'api.codetabs.com', 'api.crossref.org', 'doi.org', 'api.datacite.org', 'openlibrary.org', 'www.googleapis.com', 'export.arxiv.org', 'noembed.com', 'www.youtube.com', 'vimeo.com']) {
      expect(hosts, h).toContain('https://' + h);
    }
    expect(hosts).toContain('https://*.wikipedia.org');
  });
  it('übernimmt keine Hosts aus Kommentaren', () => {
    expect(hosts.join(' ')).not.toMatch(/workers\.dev|example/);
  });
  it('erkennt neue Hosts automatisch', () => {
    expect(connectHostsFrom("export const X = 'https://neu.example.org/api'; // https://kommentar.example.com")).toEqual(['https://neu.example.org']);
  });
});
