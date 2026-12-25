// "Send <city>": the phone's own share sheet with the picture, the line and the link. Where there is none (many
// browsers inside other apps, most laptops) a small card offers WhatsApp, the link, and the picture itself.
import type { App } from './app';
import { esc } from '../format';
import type { City } from '../types';
import { $, leave, trapFocus } from './dom';
import type { Opening } from './opening';
import { pictureLines, placePicture, SITE } from './postcard';
import type { Spot } from './spot';
import { slugOf } from './slug';
import { townKey } from './towns';
import './share.css';

/** the site's own root, wherever it is served from */
export const siteRoot = () => new URL(document.baseURI).href.replace(/[^/]*$/, '');

/** the one form of a link that is sent: /c/sylhet?sent=1, or ?place=Phagwara@-402,1268&sent=1 */
export function linkOf(s: Spot, cities: City[]): string {
  const base = location.hostname === SITE || location.protocol.startsWith('http') ? siteRoot() : `https://${SITE}/`;
  if (s.city) return `${base}c/${slugOf(s.city, cities)}?sent=1`;
  return `${base}?place=${encodeURIComponent(townKey(s.town!)).replace(/%40/g, '@').replace(/%2C/g, ',')}&sent=1`;
}

export function textOf(s: Spot, o: Opening): string {
  const [first] = pictureLines(o);
  const counted = /^At least \d/.test(first || '');
  return `${s.name}. ${first ? first + ' ' : ''}${counted ? 'What has yours seen?' : 'Find yours:'}`;
}

/** Opened by a button, never by a link in the page: a link's address can be read by the statistics, and this one holds
 *  the name of the place. An app's own browser that opens no second page goes there itself. */
export function whatsapp(message: string) {
  const to = `https://wa.me/?text=${encodeURIComponent(message)}`;
  const w = window.open(to, '_blank');
  if (w) { try { w.opener = null; } catch { /* already apart */ } } else location.assign(to);
}

const fileName = (name: string) => `${name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'my-city'}.jpg`;

/** the picture is made ahead of the tap: a share sheet only opens straight from one */
export interface Made { key: string; blob: Promise<Blob | null>; now?: Blob | null }
export function making(key: string, blob: Promise<Blob | null>): Made {
  const r: Made = { key, blob: blob.catch(() => null) };
  void r.blob.then((b) => { r.now = b; });
  return r;
}
let ready: Made | null = null;
const keyOf = (s: Spot, o: Opening) => `${s.name}|${s.hex}|${pictureLines(o).join('|')}`;
export function prepare(app: App, s: Spot, o: Opening): Made {
  const key = keyOf(s, o);
  if (ready?.key !== key) ready = making(key, placePicture(app, s, o));
  return ready!;
}

export interface Parcel { name: string; text: string; url: string; made: Made; heading: string }

export function send(app: App, s: Spot, o: Opening): Promise<void> {
  return deliver({ name: s.name, heading: `Send ${s.name}`, text: textOf(s, o), url: linkOf(s, app.d.cities), made: prepare(app, s, o) });
}

/** the phone's share sheet, or the card */
export async function deliver(p: Parcel): Promise<void> {
  const { name, text, url, made } = p;
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  // laptops have a share dialog too, but the link and the picture are what people want there
  if (typeof nav.share === 'function' && matchMedia('(pointer: coarse)').matches) {
    // a tap right after a change: the picture gets a moment to finish, not longer (the sheet must follow the tap)
    if (made.now === undefined) await Promise.race([made.blob, new Promise((r) => { window.setTimeout(r, 1500); })]);
    const files = made.now ? [new File([made.now], fileName(name), { type: 'image/jpeg' })] : [];
    const full: ShareData = { title: name, text, url, ...(files.length && nav.canShare?.({ files, text, url }) ? { files } : {}) };
    try { await nav.share(full); return; } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
      if (full.files) { try { await nav.share({ title: name, text, url }); return; } catch (e2) { if ((e2 as DOMException)?.name === 'AbortError') return; } }
    }
  }
  card(p);
}

function save(b: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

let shut: (() => void) | null = null;
/** Back closes the card, and only the card */
export function closeSend() { shut?.(); }

function card({ name, heading, text, url, made: { blob: made } }: Parcel) {
  $('#send-card')?.remove();
  const touch = matchMedia('(pointer: coarse)').matches;
  const el = document.createElement('div');
  el.id = 'send-card';
  el.className = 'send-wrap ui';
  el.innerHTML = `<div class="send-card card" role="dialog" aria-modal="true" aria-label="${esc(heading)}">
    <button type="button" class="send-x" aria-label="Close">✕</button>
    <div class="send-pic"><span class="send-wait">Making your picture…</span></div>
    ${touch ? '<p class="send-tip">Press and hold the picture to save or send it.</p>' : ''}
    <div class="send-row">${touch ? '<button type="button" class="send-btn" data-wa>Send on WhatsApp</button>' : ''}
    <button type="button" class="${touch ? 'send-more' : 'send-btn'}" data-copy>Copy link</button><button type="button" class="send-more" data-save>Save the picture</button></div>
    <p class="send-said" role="status" aria-live="polite"></p></div>`;
  document.body.appendChild(el);
  const inner = $('.send-card', el), said = $('.send-said', el);
  const release = trapFocus(inner, $('.send-btn', el));
  let href = '';
  const close = () => {
    shut = null;
    window.removeEventListener('keydown', onKey, true);
    release();
    el.id = '';
    leave(el);
    if (href) window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  window.addEventListener('keydown', onKey, true);
  shut = close;
  void made.then((b) => {
    const pic = $('.send-pic', el);
    if (!b) { pic.remove(); $('.send-tip', el)?.remove(); $('[data-save]', el)?.remove(); return; }
    href = URL.createObjectURL(b);
    const img = new Image();
    img.alt = `${name} on the map. ${text}`;
    img.width = 1080; img.height = 1350;
    img.src = href;
    pic.replaceChildren(img);
  });
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === el || t.closest('.send-x')) { close(); return; }
    if (t.closest('[data-wa]')) { whatsapp(`${text} ${url}`); return; }
    if (t.closest('[data-save]')) { void made.then((b) => { if (b) { save(b, fileName(name)); said.textContent = 'Saved. Now send it.'; } }); return; }
    if (t.closest('[data-copy]')) {
      const refused = () => { said.innerHTML = `Press and hold the link to copy it.<br><span class="send-url">${esc(url)}</span>`; };
      if (!navigator.clipboard?.writeText) { refused(); return; }
      navigator.clipboard.writeText(`${text} ${url}`).then(() => { said.textContent = 'Copied. Now send it.'; }, refused);
    }
  });
}
