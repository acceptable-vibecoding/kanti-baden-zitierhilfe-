/** Bookmarklet-Fallback: Seite im Browser der Nutzer:in lesen und per postMessage an die App geben. */

export const KBZ_MAX_HTML = 1_500_000;
export const KBZ_MAX_URL = 2048;

export interface KbzPageMessage {
  type: 'kbz-page';
  v: 1;
  url: string;
  html: string;
}

/** Strenge Prüfung für den Empfänger (Origin muss zusätzlich vom Empfänger geprüft werden). */
export function isKbzPageMessage(data: unknown): data is KbzPageMessage {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const d = data as Record<string, unknown>;
  if (d.type !== 'kbz-page' || d.v !== 1) return false;
  if (typeof d.url !== 'string' || d.url.length === 0 || d.url.length > KBZ_MAX_URL) return false;
  if (!/^https?:\/\//i.test(d.url)) return false;
  if (typeof d.html !== 'string' || d.html.length === 0 || d.html.length > KBZ_MAX_HTML) return false;
  return true;
}

/**
 * Erzeugt eine javascript:-URL. Beim Klick: App in neuem Tab öffnen (direkt im Klick, daher kein
 * Popup-Blocker), dann alle 300 ms (max. 10 s) die Seite senden, bis die App {type:'kbz-ack'} antwortet.
 * Lädt keinen fremden Code und verwendet kein eval.
 */
export function buildBookmarklet(appUrl: string): string {
  const base = appUrl.replace(/#.*$/, '');
  const origin = new URL(base).origin;
  const code =
    '(function(){' +
    `var u=${JSON.stringify(base + '#bm')},o=${JSON.stringify(origin)},w=window.open(u,"_blank");` +
    'if(!w){alert("Bitte Pop-ups für diese Seite erlauben.");return}' +
    'var m={type:"kbz-page",v:1,url:location.href,html:document.documentElement.outerHTML.slice(0,' + KBZ_MAX_HTML + ')},' +
    'n=0,d=0,t;' +
    'function a(e){if(e.origin===o&&e.data&&e.data.type==="kbz-ack"){d=1;clearInterval(t);removeEventListener("message",a)}}' +
    'addEventListener("message",a);' +
    't=setInterval(function(){if(d||++n>33){clearInterval(t);return}try{w.postMessage(m,o)}catch(x){}},300)' +
    '})()';
  return 'javascript:' + encodeURIComponent(code).replace(/%20/g, ' ').replace(/'/g, '%27');
}
