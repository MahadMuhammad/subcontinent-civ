// Thin line icons for the intro's few controls (24-unit box, drawn in the text colour).
const svg = (d: string) => `<svg class="ix-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SPEAKER = '<path d="M4 9.5h3.4L12 5.6v12.8l-4.6-3.9H4z"/>';
export const ICON_SOUND = svg(`${SPEAKER}<path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.9 6.7a7.6 7.6 0 0 1 0 10.6"/>`);
export const ICON_MUTE = svg(`${SPEAKER}<path d="m15.6 9.8 4.4 4.4M20 9.8l-4.4 4.4"/>`);
