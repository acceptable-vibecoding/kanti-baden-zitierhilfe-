/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * connect-src wird direkt aus src/metadata/proxies.ts abgeleitet (alle dort genannten https-Hosts),
 * damit Konfiguration und CSP nicht auseinanderlaufen. `${lang}.wikipedia.org` -> `*.wikipedia.org`.
 */
export function connectHostsFrom(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
  const hosts = new Set<string>();
  for (const m of code.matchAll(/https:\/\/((?:\$\{\w+\}\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) {
    hosts.add('https://' + m[1]!.replace(/^\$\{\w+\}\./, '*.').toLowerCase());
  }
  return [...hosts].sort();
}

const CONNECT_HOSTS = connectHostsFrom(readFileSync(resolve(import.meta.dirname, 'src/metadata/proxies.ts'), 'utf8'));

function cspPlugin(customProxy: string | undefined): Plugin {
  const hosts = [...CONNECT_HOSTS];
  if (customProxy) {
    try {
      hosts.push(new URL(customProxy.replace('{url}', 'x')).origin);
    } catch {
      /* ungültig: ignorieren */
    }
  }
  const csp = [
    "default-src 'self'",
    `connect-src 'self' ${hosts.join(' ')}`,
    "img-src 'self' data:",
    "style-src 'self'",
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'kbz-csp',
    apply: 'build', // im Dev-Server injiziert Vite Inline-Styles
    transformIndexHtml: (html) => html.replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: './',
    plugins: [cspPlugin(env.VITE_PAGE_PROXY)],
    build: {
      target: 'es2022',
      sourcemap: false,
      rollupOptions: {
        input: {
          index: resolve(import.meta.dirname, 'index.html'),
          hilfe: resolve(import.meta.dirname, 'hilfe.html'),
          datenschutz: resolve(import.meta.dirname, 'datenschutz.html'),
          nutzungsbedingungen: resolve(import.meta.dirname, 'nutzungsbedingungen.html'),
          impressum: resolve(import.meta.dirname, 'impressum.html'),
        },
      },
    },
    test: {
      environment: 'happy-dom',
      include: ['tests/**/*.test.ts'],
    },
  };
});
