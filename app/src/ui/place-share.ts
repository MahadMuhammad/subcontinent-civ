// Sending a place: the friend opens the same question, unspoiled. The link carries a number (?place=17), never a
// name, and the text says only how the sender's own touches went.
import type { App } from './app';
import { placeOfDay, type Place } from './places';
import { esc } from '../format';
import { coarsePointer } from './prefs';

export const placeLink = (p: Place): string => `${location.origin}${location.pathname}?place=${p.id}`;

export function placeText(p: Place, touches: { km: number; found: boolean }[], today = p === placeOfDay()): string {
  const how = touches.map((t) => (t.found ? 'found it' : `${t.km.toLocaleString('en-GB')} km`)).join(', ');
  return `“${p.line}”\n${today ? 'Today’s place: ' : ''}${how ? how + '. ' : ''}Where would you point?`;
}

/** a phone's own share sheet; otherwise a small box with the message, WhatsApp and Copy */
export async function sharePlace(app: App, p: Place, touches: { km: number; found: boolean }[], btn: HTMLElement): Promise<void> {
  const url = placeLink(p), text = placeText(p, touches);
  const nav = navigator as Navigator & { share?: (d: { text: string; url: string }) => Promise<void> };
  if (nav.share && coarsePointer()) {
    try { await nav.share({ text, url }); return; } catch (e) { if ((e as { name?: string })?.name === 'AbortError') return; }
  }
  document.getElementById('place-send')?.remove();
  const box = document.createElement('div');
  box.id = 'place-send';
  box.className = 'place-send';
  box.innerHTML = `<textarea readonly rows="3" aria-label="Message for your friend">${esc(`${text}\n${url}`)}</textarea>
    <div class="td-acts"><button type="button" class="ps-copy">Copy</button><a class="ps-wa" href="https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}" target="_blank" rel="noopener noreferrer">WhatsApp</a></div>`;
  btn.closest('.td-acts')!.after(box);
  const area = box.querySelector('textarea')!, copy = box.querySelector('.ps-copy') as HTMLButtonElement;
  copy.focus({ preventScroll: true });
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(area.value); copy.textContent = 'Copied'; app.announce('Copied. Paste it to a friend.'); }
    catch { area.focus(); area.select(); copy.textContent = 'Now copy it'; }
  };
}
