// Markdown rendering, loaded on demand: `marked` is only needed once the Civilopedia opens, so it is
// split out of the main bundle (dynamic import, same-origin chunk — fine under script-src 'self').
// The renderer is locked down: raw HTML in the source is shown as text, links must be http(s) and open in a new tab,
// and images render as their alt text (the CSP only allows same-origin images anyway).
import type { Marked as MarkedT, Tokens } from 'marked';
import { esc, safeUrl } from '../format';

let mod: MarkedT | null = null;
let loading: Promise<MarkedT> | null = null;

export function loadMarkdown(): Promise<MarkedT> {
  if (mod) return Promise.resolve(mod);
  if (!loading) {
    loading = import('marked')
      .then(({ Marked }) => {
        const m = new Marked({
          gfm: true,
          renderer: {
            html: ({ text }: Tokens.HTML | Tokens.Tag) => esc(text),
            link(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, { href, tokens }: Tokens.Link) {
              const text = this.parser.parseInline(tokens);
              const u = safeUrl(href);
              return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
            },
            image: ({ text }: Tokens.Image) => esc(text),
          },
        });
        return (mod = m);
      })
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}

/** markdown → HTML (plain escaped paragraphs until the parser has loaded) */
export function md(s: string): string {
  if (mod) return mod.parse(s, { async: false }) as string;
  return s.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('');
}
