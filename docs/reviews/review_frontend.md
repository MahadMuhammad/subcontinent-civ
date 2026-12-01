# Front-end review: Subcontinent Civ (`app/`)

> **Historical record (fixed).** Review of `prod` at `5661c66` (2026-12-01). All P1 items and P2-1 to P2-15 were
> fixed in the commits that followed (see [CHANGELOG](../../CHANGELOG.md), "Unreleased"). Line numbers refer to that
> commit, not the current code.

Reviewer: independent front-end code review, branch `prod` at `5661c66`. Date: 2026-12-01.
Scope: `app/src/**`, `app/index.html`, `app/public/_headers`, `app/tests/*.mjs`.

## Summary

| Check | Result |
|---|---|
| `bash scripts/pages/build.sh` | **Passes** in 11 s. `tsc --noEmit` is clean and the data diff matches. |
| `node app/tests/smoke.mjs out/pages` | **Passes** in 42 s. Load timings: data 0.95 s, first frame 1.6 s, ready 3.6 s. Transfer: 4.2 MB gzip data, 144 kB JS. |
| XSS sinks | No exploitable sink found. Every `innerHTML` interpolation of Wikipedia, Wikidata or URL-param text goes through `esc()`. URL params are only used as lookup keys. The CSP (`script-src 'self'`, no inline) blocks `javascript:` hrefs and inline handlers. See P2-8/P2-9 for defence in depth. |
| `target="_blank"` | All of them carry `rel="noopener"`. Markdown links get it from `civilopedia.ts:353`. |
| Listener and RAF leaks | 15 cycles of history, monsoon, city, compare and Civilopedia: window listeners went from 21 to 18, and the heap stayed at about 55–80 MB. No leak was found. |
| Mobile (iPhone 13 viewport) | No horizontal overflow on the map, Civilopedia, City View or History bar. |
| Main-thread cost (headless, fast machine) | Pan and zoom produce long tasks of 97 ms at most. Entering History: 123 ms max. Monsoon play: 91 ms max. After load, 10 long tasks of up to 278 ms while eras and monsoon decode (P2-14). |

**There is no P0.** The build is shippable. The four P1 items are state or race bugs a real user can reach. Three were reproduced in Playwright. P1-2 is reasoned from the spec, because headless Chromium allows autoplay without a gesture.

---

## P1: fix before release if at all possible

### P1-1: History "set year" race leaves the map painted in history colours outside History mode
- **Where:** `app/src/ui/eras.ts:200-207` (`setYear`), `:185-198` (`setIndex` has no `active` guard), `:593-607` (`openPolityByRef`). Reached from `tour.ts:186` (tour stop with `era`), `civilopedia.ts:447` (`era:` refs: the "⏳ Open the history map" button, polity era chips), `main.ts:128` (`?era=`), `api.ts setEra`.
- **Cause:** `setYear` does `await this.app.setLens('history')` and then `await this.ensure()`. `ensure()` also awaits `loadPedia()`, which fetches the 1.7 MB `encyclopedia.json`. If the user leaves History while that is loading (Esc in the tour, or clicking another lens), `eras.exit()` runs. `enter()` then correctly bails out, but `setYear` carries on and calls `setIndex()`, which calls `app.setEraLens(...)` although `eras.active === false`.
- **Repro (verified):** Delay `encyclopedia.json` by 3.5 s. Start the tour at stop 4 ("mughal", `era: 1650`), press Esc within about 300 ms, then wait. The final state is `erasActive:false`, `eraLens:true`, the map is painted by polity, and there is no era bar. The URL still has `era=1650`. Second variant: `app.go({type:'era',id:'1650'})`, then click the *Religion* dock button straight away. The map shows history colours while the legend says *Religion*, and the URL has both `lens=religion` and `era=1650`.
- **Impact:** On slow mobile connections, the first History interaction can leave the map in a broken, mislabelled state. The only way out is to enter History and leave it again.
- **Fix:** In `setYear` and `play`, add `if (!this.active) return;` after every `await`. In `openPolityByRef`, do the same after `setLens('history')`. Add a guard at the top of `setIndex`: `if (!this.active) return;`. Better still, use a monotonically increasing `enterToken` that `exit()` bumps, and check it after each await.

### P1-2: On phones, music does not start on the first tap, although the UI says "Sound on"
- **Where:** `app/src/ui/sound.ts:73-79`. Related: `:136-142` and `:288-291`.
- **Cause:** Unlock runs on the first `pointerdown`, `keydown` or `touchend`, and the handler removes all three listeners. On touch devices the first event is `pointerdown` with `pointerType: "touch"`. Under the HTML user-activation rules this is **not** an activation-triggering event (only `pointerup` and `touchend` are for touch, and iOS Safari needs `touchend` or `click`). So the `AudioContext` is created in the `suspended` state, `el.play()` rejects with `NotAllowedError` (swallowed at `:290`), and nothing re-arms the listener. Effects recover later, because `fx()` → `ensureCtx()` → `resume()` runs inside a click. Exploration music stays silent until the user changes mode or toggles sound. Meanwhile the 🔊 button says sound is on.
- **Repro:** Use a real Android Chrome or iOS Safari device, open a fresh profile, and tap the map once. Expected: music fades in. Actual: silence. This could not be reproduced headless, because Playwright's Chromium let `new Audio().play()` succeed with no gesture at all, so the smoke test can't catch it either.
- **Fix:** Listen on `pointerup`, `touchend`, `click` and `keydown`, and keep the listeners until playback actually works. In `fadeIn`, on a `play()` rejection with `NotAllowedError`, set `this.unlocked = false` and re-install the gesture listeners. Call `ctx.resume()` inside the same gesture.

### P1-3: Pressing Esc and then T quickly (or a double-click on Tour) loses the user's own view
- **Where:** `app/src/ui/tour.ts:112-130` (`stop`) and `:68-82` (`start`).
- **Cause:** `stop()` sets `active = false` and then **awaits a 220 ms fade** before `restore(saved)`. A `start()` during that window sees `!active` and snapshots the *tour's* state as the user's view. The pending `restore` of the first tour then also runs underneath the second tour.
- **Repro (verified):** Load the map, press `t`, wait 150 ms, press `Esc`, wait 50 ms, press `t`, wait 3 s, then press `Esc`. Result: the lens stays `political` (the tour's lens) and the camera stays at `y=-106, zoom=0.275` instead of the original `y=178, zoom=0.219`.
- **Impact:** After the tour the map does not return to where the user was, and a tour lens is left on.
- **Fix:** Keep `this.stopping: Promise<void> | null`. In `start()`, `await this.stopping` before taking the snapshot. Alternatively, run `restore()` before the card fade, or snapshot synchronously in `stop()` and skip the snapshot when a restore is pending.

### P1-4: A transient network failure on an optional file degrades the Civilopedia, City chronicle and History until a reload
- **Where:** `app/src/ui/v2data.ts:37-52` (`getJSON` resolves to a fallback, and `once()` memoizes that fallback forever). `app/src/ui/civilopedia.ts:175-179` (`building` is memoized). `app/src/ui/md.ts`: `marked` is a lazy chunk, so offline it falls back to raw paragraphs, which `assemble()` then caches.
- **Repro (verified):** Load the map, `context.setOffline(true)`, open the Civilopedia at *History*. It shows only 10 generated chapters, opens on "Did you know?", and says nothing about missing content. City View → the Chronicle is empty. `setOffline(false)` and reopen: still 10 chapters, same result.
- **Impact:** A 1.7 MB file is fetched on demand over mobile data. One failed request silently removes most of the encyclopedia for the session, and `eras.json` failing hides the History button for the session.
- **Fix:** Don't memoize a failed load: in `once()`, delete the memo entry when the loader returned its fallback, or make `getJSON` throw and have `once` drop rejected promises. In the Civilopedia, show "Some chapters could not be loaded — Retry" when `encyclopedia.json` failed, and reset `this.building` and `this.topics`. Do the same for `marked`: rebuild topics once `loadMarkdown()` succeeds.

---

## P2: should fix, not blocking

1. **The previous lens leaks into History mode.** `app.ts:530` (`setLens('history')` exits monsoon but keeps `this.lensScale`), and the tooltip at `app.ts:1064`. To reproduce, choose Monsoon (or Religion), then History, then hover a hex. The tooltip shows "🌧️ Monsoon · July: 347 mm" or "🕌 Religion: Hinduism" next to the realm line, and the body keeps `lens-on`. Fix: when entering History, clear `lensScale` and `explorerLensScale` and call `renderTotals()` and `updateLegend()`. Alternatively, skip the lens line in `tooltip()` while `eras.active`.
2. **Onboarding does not block global shortcuts.** `onboarding.ts:118-125` and `app.ts:1182-1226`. During onboarding, `t` starts the tour under the onboarding overlay (`body` = `ob-on tour-on`, two dialogs). `l`, `e` and `w` open menus and panels behind it. Fix: `Tour.start()` should call `onboarding.finish(true)`, and while onboarding is active `app.key` should ignore everything except `m` and Esc.
3. **Compare edge cases** (`compare.ts:38-52`, `:131-150`, `main.ts:132`).
   - `?compare=Lahore,Lahore` opens a city-vs-itself card.
   - `?compare=Lahore,d:0` (city vs district) opens a card that says "No comparable statistics". `parse` should reject same-key and mixed-kind pairs.
   - If the card is closed while `cityinfo.json` is still loading, it pops up anyway when the load finishes (verified: Esc 200 ms after `open()`, and the card appears 2.5 s later with `compare=6,1` in the URL). Add an open token and check it after the await.
   - There is no loading feedback for the 2.5 s the first compare waits on `cityinfo.json` (1.7 MB). Render the card first and fill in the chronicle rows afterwards.
4. **The `tour` URL param is never removed** (`main.ts:151`; `syncURL` at `app.ts:436-454` keeps unknown params). After `?tour=1` the address bar keeps `tour=1` for the whole session, so a Share link opens the tour instead of the shared view. Delete `tour` in `syncURL`, or when the tour stops.
5. **`?era=` is not validated** (`main.ts:128`). `?era=abc` gives `NaN`, and `?era=1e999` gives `Infinity`. Both jump silently to 2200 BCE (`nearest()` never improves on index 0). Use `const y = Number(p); if (Number.isFinite(y)) …`.
6. **Copy is inconsistent with the data.** `app.ts:654` and `onboarding.ts:187` say History runs "from 500 BCE to today", but `eras.json` starts at **2200 BCE** (33 snapshots, −2200 to 2024). Derive the text from `years[0]`.
7. **`parseYear` is wrong for BCE ranges** (`v2data.ts:134-141`). "7000–2500 BCE" parses to `7000` (CE), and the century branch can never run because the first regex already matches the digit in "5th c.". This is latent today: every such encyclopedia item is de-duplicated against `eras.json` timeline titles. Any future history item that is not in the timeline will be placed thousands of years off. Fix: match `(\d+)\s*(?:–|-)\s*(\d+)\s*(BCE|BC)` first and apply the era to both ends, then handle `\d+(st|nd|rd|th)\s*c`.
8. **Markdown output is not sanitised** (`md.ts:16`, rendered at `civilopedia.ts:373` and `panels.ts:527`). `marked` passes raw HTML and any link scheme through. The CSP stops script execution, but HTML injection (`<form>`, `<meta http-equiv=refresh>`, `<style>`, fake links) would still render if Wikipedia-derived `body` text ever carried tags. Today 0 of 174 bodies contain tags. Fix: a `marked` renderer that drops `html` tokens and only allows `https?:` or `?pedia=` hrefs, or DOMPurify (about 20 kB, lazy-loaded with `marked`).
9. **Link scheme is not checked for data URLs.** `panels.ts:172` and `:532`, `civilopedia.ts:380`, `eras.ts:535`. `sources.json` has two non-http URLs (`pipeline/71_cityinfo/make_curated.py`, `data/interim/districts/`), which render as broken relative links to `map.mmahad.com/pipeline/...`. Only emit `<a href>` when `/^https?:\/\//.test(url)`, otherwise plain text.
10. **`decodeURIComponent` can throw** in the Civilopedia click handler (`civilopedia.ts:148`) on a malformed `%` in a markdown `?pedia=` link. Wrap it in try/catch.
11. **Search snippet highlighting can split HTML entities** (`civilopedia.ts:420-424`). The query is matched against `esc(text)`, so a query of `amp`, `quot` or `lt` can wrap part of `&amp;` in `<mark>`, and the entity then renders as literal text. Escape each segment after splitting the raw text, not before.
12. **Data loading has no timeout** (`data.ts:22-39`). A stalled `hexes.json` leaves the loader waiting forever. The "taking longer" hint at `main.ts:95` is appended to the label once and is overwritten by the next progress tick. Fix: an `AbortController` with about 45 s per file, which throws `DataLoadError` so the retry screen appears. Put the hint in its own element.
13. **devicePixelRatio changes** (`map.ts:86-104`). The `ResizeObserver` does not fire when a window moves between monitors with the same CSS size, so the canvas stays at the old DPR. `spriteCache` (`map.ts:47`) is also not cleared on DPR change, so city banners render blurry or oversized. Add a `matchMedia('(resolution: Xdppx)')` listener that calls `resize()` and `clearSprites()`.
14. **Post-load main-thread work.** 10 long tasks of up to 278 ms run right after `ready`, while `eras.json` and `monsoon.json` parse and decode (`app.ts:88,92`). On low-end phones this is probably about 1 s of jank during the first pan. Defer with `requestIdleCallback`, or move the base64 decode to a worker.
15. **Data cache skew after a deploy** (`_headers` `/data/*`: `max-age=3600, must-revalidate`, with unversioned names). For up to an hour a returning visitor can run the new JS against cached old JSON, or mix old and new files. The `eras`/`monsoon` length checks only warn and drop data. Fix: append `?v=<build hash>` to data URLs (and to the two `<link rel=preload>` tags in `index.html`), or fingerprint the filenames.
16. **Dead code shipped.** `App.openHelpPanel` and `helpView` are unreachable (`app.ts:463`, `panels.ts:517`), and `void layerColor` (`app.ts:1252`) exists only to silence a lint. `tsc --noUnusedLocals` reports 8 unused symbols. The `as any` casts (`compare.ts:212,234`, `explorer.ts:100`, canvas `letterSpacing`) hide no bugs, but `compare.ts:234`'s `(A as any).approx` is unnecessary because `approx` is already typed.
17. **Test harness gaps.**
    - `app/tests/serve.mjs` has no `.mp3` type, so audio is served as `application/octet-stream` with `nosniff`, unlike Cloudflare's `audio/mpeg`.
    - Headless Chromium allows autoplay without a gesture, so P1-2 can't be caught.
    - The smoke test never throttles requests, so the P1-1, P1-3, P1-4 and P2-3 races are untested.
    - Suggest adding `page.route` delays for `encyclopedia.json` and `cityinfo.json`, plus a run with `--autoplay-policy=user-gesture-required`.

---

## What was exercised (Playwright, built site served by `app/tests/serve.mjs` with the production `_headers`)

- **Deep links**, all of which load without console errors:
  - Ignored or fallback, as expected: `?city=999999`, `?pedia=nonexistent` (falls back to History), `?view=NaN,1,2`, `?view=1e9,1e9,1e9` (clamped), `?lens=<script>…`, `?worldview=zz`, `?explorer=foo,bar` (falls back to the defaults), `?advisor=zzz`, `?pedia=%E0%A4%A`, `?city='"><img src=x>`.
  - Clamped: `?lens=monsoon_months&month=99` / `-3`, `?tour=999` / `abc`.
  - Bugs: `?era=abc` and `?era=1e999` (P2-5), `?compare=Lahore,Lahore` (P2-3).
- **Search** (top bar and Civilopedia): `<script>`, `<img onerror>`, emoji, 20 000 characters, regex metacharacters, NUL, whitespace and entity fragments. No markup was injected and there were no errors.
- **Rapid mode switching:** 11 dock clicks at 30 ms intervals ending on History gave a consistent final state (one bar, correct body classes), apart from the P2-1 tooltip leak.
- **Races under throttled `encyclopedia.json` / `cityinfo.json`:** P1-1 and P2-3 were reproduced.
- **Onboarding:** step forward with arrow keys, `t` mid-step (P2-2), and Esc.
- **Sound:** toggling during the tour (6× `m`), arrow keys, Esc, and the tour → explore music hand-off all work. Effects and speech cancel cleanly. Esc → `t` → Esc reproduced P1-3.
- **Other:** back and forward across `?city`, `?pedia` and `?era` pages, viewport resizes from 320 to 1920 px, iPhone 13 emulation, offline after load (P1-4), and a stalled `hexes.json` (P2-12).

Harness scripts were ad-hoc Playwright scripts (not committed).
