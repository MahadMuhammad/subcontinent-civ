import { storeGet, storeSet } from './ui/prefs';

const preference = 'civ-analytics-opt-in';
const selector = 'input[data-analytics-opt-in]';
const buildID: unknown = import.meta.env.VITE_GA4_MEASUREMENT_ID;
const measurementID = typeof buildID === 'string' ? buildID.trim() : '';
const available = import.meta.env.PROD && location.hostname === 'map.mmahad.com' && /^G-[A-Z0-9]+$/.test(measurementID);
const disableFlag = `ga-disable-${measurementID}` as const;
const tagWindow = window as unknown as { dataLayer?: IArguments[] } & Partial<Record<typeof disableFlag, boolean>>;

type MapEvent = 'history_open' | 'tour_start' | 'tour_complete';
type UsageEvent = [name: MapEvent] | [name: 'lens_change', params: { lens_key: string }];

let allowedLenses: ReadonlySet<string> = new Set();
let enabled = false;
let script: HTMLScriptElement | null = null;
let loaded = false;
let configured = false;
const pending: UsageEvent[] = [];

function gtag(..._command: unknown[]) {
  (tagWindow.dataLayer ??= []).push(arguments);
}

function referrerOrigin(): string {
  try {
    const url = new URL(document.referrer);
    return url.protocol === 'https:' || url.protocol === 'http:' ? `${url.origin}/` : '';
  } catch { return ''; }
}

function startTracking() {
  if (!configured) {
    configured = true;
    const page = { page_location: `${location.origin}/`, page_referrer: referrerOrigin() };
    gtag('js', new Date());
    gtag('config', measurementID, {
      ...page,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: location.hostname,
    });
    gtag('event', 'page_view', page);
  }
  for (const event of pending) gtag('event', ...event);
  pending.length = 0;
}

function loadTag() {
  if (script) return;
  script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementID}`;
  tagWindow.dataLayer ??= [];
  script.addEventListener('load', () => {
    loaded = true;
    if (enabled) startTracking();
  }, { once: true });
  script.addEventListener('error', () => {
    script?.remove();
    script = null;
    pending.length = 0;
  }, { once: true });
  document.head.appendChild(script);
}

function updatePreference(next: boolean) {
  enabled = next;
  tagWindow[disableFlag] = !enabled;
  if (enabled) {
    if (loaded) startTracking(); else loadTag();
  } else {
    pending.length = 0;
  }
  for (const input of document.querySelectorAll<HTMLInputElement>(selector)) input.checked = enabled;
}

export function initAnalytics(lensKeys: readonly string[]) {
  if (!available) return;
  allowedLenses = new Set(lensKeys);
  updatePreference(storeGet(preference) === '1');

  document.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.matches(selector)) return;
    storeSet(preference, input.checked ? '1' : null);
    updatePreference(input.checked);
  });
  window.addEventListener('storage', (event) => {
    if (event.key === preference || event.key === null) updatePreference(storeGet(preference) === '1');
  });
}

export function analyticsControl(): string {
  if (!available) return '';
  return `<label class="analytics-control"><input type="checkbox" data-analytics-opt-in${enabled ? ' checked' : ''}> Share map usage with Google Analytics</label>`;
}

function track(...event: UsageEvent) {
  if (!enabled) return;
  if (loaded) gtag('event', ...event);
  else if (script && pending.length < 64) pending.push(event);
}

export function trackLens(key: string) {
  if (allowedLenses.has(key)) track('lens_change', { lens_key: key });
}

export function trackEvent(name: MapEvent) {
  track(name);
}
