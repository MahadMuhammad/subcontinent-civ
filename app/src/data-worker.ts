// Off-main-thread download for the data that arrives after the first map frame (data.ts LATE_PARTS).
// The worker fetches and decodes the file (so a busy main thread never slows the download), applies the
// display relabels, and for features.json (5–6 MB, one JSON.parse would freeze a phone for ~0.4 s) parses
// it and hands each layer back as its own small JSON string, so the main thread can parse one layer per
// task. Same-origin module worker: allowed by the site CSP (script-src / connect-src 'self').
import { relabel } from './relabel';

export interface LateRequest { id: number; url: string; name: string; split: boolean }
export interface LateReply { id: number; text: string | null; layers?: [string, string][] }

/** a file that sends nothing for this long is given up on (same rule as the main-thread loader) */
const STALL_MS = 45000;

async function fetchText(url: string): Promise<string | null> {
  for (let attempt = 0; ; attempt++) {
    const ac = new AbortController();
    let stalled = false, timer = 0;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; ac.abort(); }, STALL_MS) as unknown as number; };
    arm();
    let retry = false;
    try {
      const res = await fetch(url, { signal: ac.signal });
      if (!res.ok) retry = res.status >= 500;
      else if (!res.body) return await res.text();
      else {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          arm();
          chunks.push(value);
          total += value.length;
        }
        const all = new Uint8Array(total);
        let o = 0;
        for (const c of chunks) { all.set(c, o); o += c.length; }
        return new TextDecoder().decode(all);
      }
    } catch (e) {
      console.warn(stalled ? `fetch stalled for ${STALL_MS / 1000} s` : 'fetch failed', url, e);
      retry = !stalled;
    } finally {
      clearTimeout(timer);
    }
    if (!retry || attempt >= 1) return null;
    await new Promise((r) => setTimeout(r, 600));
  }
}

self.onmessage = async (e: MessageEvent<LateRequest>) => {
  const { id, url, name, split } = e.data;
  let reply: LateReply = { id, text: null };
  try {
    const raw = await fetchText(url);
    const text = raw == null ? null : relabel(name, raw);
    reply = { id, text };
    if (text != null && split) {
      try {
        const v = JSON.parse(text) as { layers?: Record<string, unknown> } | null;
        if (v && v.layers && typeof v.layers === 'object' && !Array.isArray(v.layers)) {
          reply = { id, text: null, layers: Object.entries(v.layers).map(([k, L]) => [k, JSON.stringify(L)]) };
        }
      } catch { /* unparseable: send the text back, the main thread reports it */ }
    }
  } catch (err) {
    console.warn('[data-worker]', name, err);
  }
  (self as unknown as Worker).postMessage(reply);
};
