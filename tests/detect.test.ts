import { describe, expect, it } from 'vitest';
import { detectInput, hostToUnicode, isbn10Valid, isbn13Valid } from '../src/metadata/detect';

const ok = (s: string) => {
  const r = detectInput(s);
  if (!r.ok) throw new Error('expected ok: ' + r.error);
  return r;
};

describe('detectInput: URLs', () => {
  it('ergänzt https:// und trimmt', () => {
    const r = ok('  www.srf.ch/news/x  ');
    expect(r.kind).toBe('url');
    if (r.kind === 'url') {
      expect(r.url).toBe('https://www.srf.ch/news/x');
      expect(r.host).toBe('srf.ch');
    }
  });
  it('entfernt Tracking-Parameter, behält echte', () => {
    const r = ok('https://example.com/a?id=5&utm_source=x&fbclid=abc&gclid=1&utm_medium=y');
    expect(r.kind === 'url' && r.url).toBe('https://example.com/a?id=5');
    const r2 = ok('https://example.com/a?utm_source=x');
    expect(r2.kind === 'url' && r2.url).toBe('https://example.com/a');
  });
  it('behält Wikipedia-oldid', () => {
    const r = ok('https://de.wikipedia.org/w/index.php?title=Baden&oldid=123&utm_campaign=z');
    expect(r.kind === 'url' && r.url).toBe('https://de.wikipedia.org/w/index.php?title=Baden&oldid=123');
  });
  it('Fragmente: bleiben im Zitat-URL, nicht im Abruf-URL; Text-Fragmente fallen weg', () => {
    const r = ok('https://example.com/a#kapitel-2');
    expect(r.kind === 'url' && r.url).toBe('https://example.com/a#kapitel-2');
    expect(r.kind === 'url' && r.fetchUrl).toBe('https://example.com/a');
    const r2 = ok('https://example.com/a#:~:text=foo');
    expect(r2.kind === 'url' && r2.url).toBe('https://example.com/a');
  });
  it('trimmt umgebende Zeichen/Satzzeichen', () => {
    expect(ok('<https://example.com/x>').kind).toBe('url');
    expect(ok('(https://example.com/x).').kind).toBe('url');
  });
  it('IDN-Domains', () => {
    const r = ok('https://bücher.ch/seite');
    expect(r.kind === 'url' && r.host).toBe('xn--bcher-kva.ch');
    expect(hostToUnicode('xn--bcher-kva.ch')).toBe('bücher.ch');
    expect(hostToUnicode('www.xn--mnchen-3ya.de')).toBe('www.münchen.de');
  });
  it('Host:Port ohne Schema', () => {
    expect(ok('example.com:8080/x').kind).toBe('url');
  });
  it.each([
    'localhost', 'http://localhost:3000/x', 'http://127.0.0.1/', 'http://192.168.1.5/x', 'http://10.0.0.1',
    'http://172.16.5.4', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://2130706433/', 'http://foo.local/',
    'http://intranet', 'http://0.0.0.0',
  ])('lehnt lokale/private Adresse ab: %s', (s) => {
    const r = detectInput(s);
    expect(r.ok).toBe(false);
  });
  it.each(['javascript:alert(1)', 'data:text/html,<h1>x</h1>', 'file:///etc/passwd', 'ftp://example.com/x', 'mailto:a@b.ch', 'JAVASCRIPT:alert(1)'])(
    'lehnt Schema ab: %s',
    (s) => {
      const r = detectInput(s);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/nicht unterstützt|nicht wie/);
    },
  );
  it.each(['', '   ', 'hallo welt', 'asdf', 'foo.123', 'ein satz mit punkt. und mehr', '12345', 'https://', 'http://exa mple.com'])(
    'lehnt Müll ab: "%s"',
    (s) => {
      const r = detectInput(s);
      expect(r.ok).toBe(false);
    },
  );
  it('klare deutsche Meldung bei Müll', () => {
    const r = detectInput('hallo welt');
    expect(!r.ok && r.error).toBe('Das sieht nicht wie ein Link, eine DOI oder eine ISBN aus.');
  });
  it('sehr lange Eingaben', () => {
    expect(detectInput('a'.repeat(10000)).ok).toBe(false);
    const r = detectInput('https://example.com/' + 'a'.repeat(3000));
    expect(!r.ok && r.error).toMatch(/zu lang/);
    expect(detectInput('https://example.com/' + 'a'.repeat(500)).ok).toBe(true);
  });
  it('entfernt Zero-Width-Zeichen', () => {
    expect(ok('​https://example.com/﻿').kind).toBe('url');
  });
});

describe('detectInput: DOI', () => {
  it('bare DOI', () => {
    const r = ok('10.1038/nature12373');
    expect(r.kind === 'doi' && r.doi).toBe('10.1038/nature12373');
  });
  it('mit Präfix und doi.org-URLs', () => {
    for (const s of ['doi:10.1038/nature12373', 'DOI: 10.1038/nature12373', 'https://doi.org/10.1038/nature12373', 'doi.org/10.1038/nature12373', 'http://dx.doi.org/10.1038/nature12373', 'https://doi.org/10.1038%2Fnature12373']) {
      const r = ok(s);
      expect(r.kind === 'doi' && r.doi).toBe('10.1038/nature12373');
    }
  });
  it('entfernt Satzzeichen am Ende', () => {
    const r = ok('10.1038/nature12373.');
    expect(r.kind === 'doi' && r.doi).toBe('10.1038/nature12373');
  });
  it('ungültige doi.org-URL', () => {
    expect(detectInput('https://doi.org/foo').ok).toBe(false);
  });
});

describe('detectInput: ISBN', () => {
  it('prüft Prüfziffern', () => {
    expect(isbn10Valid('3257230169')).toBe(false);
    expect(isbn10Valid('0306406152')).toBe(true);
    expect(isbn10Valid('080442957X')).toBe(true);
    expect(isbn13Valid('9780306406157')).toBe(true);
    expect(isbn13Valid('9780306406158')).toBe(false);
  });
  it('ISBN-13 mit Bindestrichen/Leerzeichen', () => {
    for (const s of ['978-0-306-40615-7', '978 0 306 40615 7', 'ISBN 978-0-306-40615-7', 'ISBN-13: 9780306406157', '9780306406157']) {
      const r = ok(s);
      expect(r.kind === 'isbn' && r.isbn).toBe('9780306406157');
    }
  });
  it('ISBN-10 wird zu ISBN-13 normalisiert (auch X)', () => {
    expect(ok('0-306-40615-2').kind === 'isbn' && (ok('0-306-40615-2') as any).isbn).toBe('9780306406157');
    expect((ok('0-8044-2957-X') as any).isbn).toBe('9780804429573');
  });
  it('falsche Prüfziffer -> klare Meldung', () => {
    const r = detectInput('978-0-306-40615-8');
    expect(!r.ok && r.error).toMatch(/ISBN ist ungültig/);
    const r2 = detectInput('ISBN 0-306-40615-3');
    expect(!r2.ok && r2.error).toMatch(/ISBN ist ungültig/);
  });
});

describe('detectInput: arXiv', () => {
  it('Präfix, bare ID, URLs', () => {
    for (const s of ['arXiv:1706.03762', '1706.03762', 'arXiv:1706.03762v5', 'https://arxiv.org/abs/1706.03762v2', 'arxiv.org/pdf/1706.03762.pdf']) {
      const r = ok(s);
      expect(r.kind === 'arxiv' && r.id).toBe('1706.03762');
    }
    const old = ok('arxiv.org/abs/hep-th/9901001');
    expect(old.kind === 'arxiv' && old.id).toBe('hep-th/9901001');
  });
});
