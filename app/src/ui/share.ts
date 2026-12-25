// "Send <city>": the phone's own share sheet with the picture, the line and the link. Where there is none (many
// browsers inside other apps, most laptops) a small card offers WhatsApp, the link, and the picture itself.
import type { App } from './app';
import { esc } from '../format';
import type { City } from '../types';
import { $, trapFocus } from './dom';
import type { Opening } from './opening';
import { pictureLines, placePicture, SITE } from './postcard';
import type { Spot } from './spot';
import { slugOf } from './slug';
import { townKey } from './towns';
import './share.css';

/** the site's own root, wherever it is served from */
const root = () => new URL(document.baseURI).href.replace(/[^/]*$/, '');

/** the one form of a link that is sent: /c/sylhet?sent=1, or ?place=Phagwara@-402,1268&sent=1 */
export function linkOf(s: Spot, cities: City[]): string {
  const base = location.hostname === SITE || location.protocol.startsWith('http') ? root() : `https://${SITE}/`;
  if (s.city) return `${base}c/${slugOf(s.city, cities)}?sent=1`;
  return `${base}?place=${encodeURIComponent(townKey(s.town!)).replace(/%40/g, '@').replace(/%2C/g, ',')}&sent=1`;
}

export function textOf(s: Spot, o: Opening): string {
  const [first] = pictureLines(o);
  const counted = /^At least \d/.test(first || '');
  return `${s.name}. ${first ? first + ' ' : ''}${counted ? 'How many has yours seen?' : 'Find yours:'}`;
}

const fileName = (s: Spot) => `${s.name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'my-city'}.jpg`;

/** the picture is made ahead of the tap: a share sheet only opens straight from one */
let ready: { key: string; blob: Promise<Blob | null>; now?: Blob | null } | null = null;
const keyOf = (s: Spot, o: Opening) => `${s.name}|${s.hex}|${pictureLines(o).join('|')}`;
export function prepare(app: App, s: Spot, o: Opening): Promise<Blob | null> {
  const key = keyOf(s, o);
  if (ready?.key !== key) {
    const r: NonNullable<typeof ready> = { key, blob: placePicture(app, s, o).catch(() => null) };
    ready = r;
    void r.blob.then((b) => { r.now = b; });
  }
  return ready!.blob;
}

export async function send(app: App, s: Spot, o: Opening): Promise<void> {
  const text = textOf(s, o), url = linkOf(s, app.d.cities);
  const made = prepare(app, s, o);
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  // laptops have a share dialog too, but the link and the picture are what people want there
  if (typeof nav.share === 'function' && matchMedia('(pointer: coarse)').matches) {
    const b = ready?.now;
    const files = b ? [new File([b], fileName(s), { type: 'image/jpeg' })] : [];
    const full: ShareData = { title: s.name, text, url, ...(files.length && nav.canShare?.({ files, text, url }) ? { files } : {}) };
    try { await nav.share(full); return; } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
      if (full.files) { try { await nav.share({ title: s.name, text, url }); return; } catch (e2) { if ((e2 as DOMException)?.name === 'AbortError') return; } }
    }
  }
  card(app, s, text, url, made);
}

function save(b: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function card(app: App, s: Spot, text: string, url: string, made: Promise<Blob | null>) {
  $('#send-card')?.remove();
  const touch = matchMedia('(pointer: coarse)').matches;
  const el = document.createElement('div');
  el.id = 'send-card';
  el.className = 'send-wrap ui';
  el.innerHTML = `<div class="send-card card" role="dialog" aria-modal="true" aria-label="Send ${esc(s.name)}">
    <button type="button" class="send-x" aria-label="Close">✕</button>
    <div class="send-pic"><span class="send-wait">Making your picture…</span></div>
    ${touch ? '<p class="send-tip">Press and hold the picture to save or send it.</p>' : ''}
    <div class="send-row">${touch ? `<a class="send-btn" data-wa href="https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>` : ''}
    <button type="button" class="${touch ? 'send-more' : 'send-btn'}" data-copy>Copy link</button><button type="button" class="send-more" data-save>Save the picture</button></div>
    <p class="send-said" role="status" aria-live="polite"></p></div>`;
  document.body.appendChild(el);
  const inner = $('.send-card', el), said = $('.send-said', el);
  const release = trapFocus(inner, $('.send-btn', el));
  let href = '';
  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    release();
    el.remove();
    if (href) window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  window.addEventListener('keydown', onKey, true);
  void made.then((b) => {
    const pic = $('.send-pic', el);
    if (!b) { pic.remove(); $('.send-tip', el)?.remove(); $('[data-save]', el)?.remove(); return; }
    href = URL.createObjectURL(b);
    const img = new Image();
    img.alt = `${s.name} on the map. ${text}`;
    img.width = 1080; img.height = 1350;
    img.src = href;
    pic.replaceChildren(img);
  });
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === el || t.closest('.send-x')) { close(); return; }
    if (t.closest('[data-save]')) { void made.then((b) => { if (b) { save(b, fileName(s)); said.textContent = 'Saved. Now send it.'; } }); return; }
    if (t.closest('[data-copy]')) {
      const refused = () => { said.innerHTML = `Press and hold the link to copy it.<br><a href="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</a>`; };
      if (!navigator.clipboard?.writeText) { refused(); return; }
      navigator.clipboard.writeText(`${text} ${url}`).then(() => { said.textContent = 'Copied. Now send it.'; }, refused);
    }
  });
}
