import type { SourceData } from '../../types';
import { fetchJson } from '../http';
import { parseAuthors } from '../names';
import { OEMBED_ENDPOINTS } from '../proxies';
import { addWarning, cleanText, emptySource, type Ctx } from '../util';

type J = any;

export type VideoPlatform = 'youtube' | 'vimeo';

export function videoPlatform(host: string): VideoPlatform | null {
  const h = host.toLowerCase().replace(/^www\.|^m\./, '');
  if (h === 'youtube.com' || h === 'youtu.be' || h === 'music.youtube.com' || h === 'youtube-nocookie.com') return 'youtube';
  if (h === 'vimeo.com' || h === 'player.vimeo.com') return 'vimeo';
  return null;
}

/** Normalisiert YouTube-/Vimeo-Links auf eine kanonische Watch-URL. */
export function canonicalVideoUrl(url: string, platform: VideoPlatform): string {
  try {
    const u = new URL(url);
    if (platform === 'youtube') {
      let id: string | null = null;
      if (u.hostname.replace(/^www\./, '') === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
      else if (u.pathname === '/watch') id = u.searchParams.get('v');
      else {
        const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{6,})/);
        if (m) id = m[1];
      }
      return id ? `https://www.youtube.com/watch?v=${id}` : url;
    }
    const m = u.pathname.match(/\/(\d{5,})/);
    return m ? `https://vimeo.com/${m[1]}` : url;
  } catch {
    return url;
  }
}

export function parseOEmbed(json: J, platform: VideoPlatform, url: string, now: Date): SourceData {
  const src = emptySource('video', now);
  src.url = url;
  src.platform = platform === 'youtube' ? 'YouTube' : 'Vimeo';
  src.siteName = src.platform;
  if (json?.title) {
    src.title = cleanText(json.title);
    src.confidence.title = 'high';
  }
  const channel = cleanText(json?.author_name);
  if (channel) {
    const parsed = parseAuthors([channel], { siteName: src.platform });
    // Kanalnamen sind Anzeigenamen: Einzelwörter und Marken als Organisation behandeln.
    src.authors = parsed.length ? parsed : [{ family: channel, isOrganization: true }];
    src.confidence.authors = 'low';
    addWarning(src, `Als Autor wurde der Kanal „${channel}“ übernommen – bitte prüfen (Person oder Organisation?).`);
  }
  if (json?.duration && typeof json.duration === 'number') {
    const s = Math.round(json.duration);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    src.duration = h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
  }
  if (json?.upload_date && typeof json.upload_date === 'string') {
    const d = json.upload_date.slice(0, 10).replace(/\s/g, '-');
    const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) src.published = { year: +m[1], month: +m[2], day: +m[3] };
  }
  return src;
}

export async function resolveOEmbed(url: string, platform: VideoPlatform, ctx: Ctx): Promise<SourceData | null> {
  const now = ctx.now();
  const canon = canonicalVideoUrl(url, platform);
  for (const build of OEMBED_ENDPOINTS[platform]) {
    try {
      const j = await fetchJson<J>(ctx, build(canon));
      if (j && !j.error && j.title) return parseOEmbed(j, platform, canon, now);
    } catch {
      /* nächster Endpunkt */
    }
  }
  return null;
}
