/** One coherent icon set (24px grid, rounded strokes). */
const P: Record<string, string> = {
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.5" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="10.8" y="10.5" width="2.4" height="7" rx="1.2" fill="currentColor"/><circle cx="12" cy="7.4" r="1.5" fill="currentColor"/>',
  left: '<path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  right: '<path d="M9 5 L16 12 L9 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M20 12 H5 M11 5 L4 12 L11 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M3.5 11.5 L12 4 L20.5 11.5 M6 10 V20 H10 V14.5 H14 V20 H18 V10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" fill="#ffc45f"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 4M17 6h2.5a2.5 2.5 0 0 1-2.5 4" fill="none" stroke="#ffc45f" stroke-width="1.8"/><rect x="10.5" y="12.5" width="3" height="4" fill="#e0a42c"/><rect x="7.5" y="16.5" width="9" height="3" rx="1" fill="#ffc45f"/>',
  cap: '<path d="M12 4 L22 9 L12 14 L2 9 Z" fill="#ffc45f"/><path d="M6 11.5v4c0 1.5 3 3 6 3s6-1.5 6-3v-4l-6 3-6-3Z" fill="#e0a42c"/><path d="M20 9.5v5" stroke="#ffc45f" stroke-width="1.6" stroke-linecap="round"/>',
  club: '<circle cx="8" cy="8" r="3" fill="currentColor"/><circle cx="16" cy="8" r="3" fill="currentColor"/><path d="M2.5 18c0-3 2.5-5 5.5-5s5.5 2 5.5 5Z M10.5 18c0-3 2.5-5 5.5-5s5.5 2 5.5 5Z" fill="currentColor"/>',
  play: '<path d="M7 4.5 L19 12 L7 19.5 Z" fill="currentColor"/>',
  retry: '<path d="M19 12a7 7 0 1 1-2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M19.5 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  brush: '<path d="M14.5 4.5l5 5-8 8-5-5Z" fill="currentColor"/><path d="M6 13.5c-2 0-3 1.5-3 3.5 0 1.5-.5 2.5-1 3 3 0 7-.5 7-4Z" fill="currentColor"/>',
  target: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8Z" fill="#ffc45f"/>',
  note: '<path d="M9 18.5V6l11-2.5V16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.5" cy="18.5" r="2.8" fill="currentColor"/><circle cx="17.5" cy="16" r="2.8" fill="currentColor"/>',
  replay: '<path d="M5 12a7 7 0 1 0 2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.5 3.5v5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 9.5l4.5 2.5-4.5 2.5Z" fill="currentColor"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z" fill="currentColor"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z" fill="currentColor"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  cue: '<path d="M3 21 L19 5" stroke="#e9c98f" stroke-width="3" stroke-linecap="round"/><path d="M3 21 L9 15" stroke="#6b3a24" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="4" r="1.6" fill="#3f78c8"/>',
};

export function icon(name: string, cls = ''): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" class="${cls}">${P[name] ?? ''}</svg>`;
}
