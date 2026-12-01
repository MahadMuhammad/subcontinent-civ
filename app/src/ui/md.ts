// Markdown rendering, loaded on demand: `marked` is only needed once the Civilopedia opens, so it is
// split out of the main bundle (dynamic import, same-origin chunk — fine under script-src 'self').
import { esc } from '../format';

type Marked = typeof import('marked');
let mod: Marked | null = null;
let loading: Promise<Marked> | null = null;

export function loadMarkdown(): Promise<Marked> {
  if (mod) return Promise.resolve(mod);
  if (!loading) loading = import('marked').then((m) => (mod = m)).catch((e) => { loading = null; throw e; });
  return loading;
}

/** markdown → HTML (plain escaped paragraphs until the parser has loaded) */
export function md(s: string): string {
  if (mod) return mod.marked.parse(s, { async: false }) as string;
  return s.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('');
}
