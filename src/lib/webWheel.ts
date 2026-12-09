// Web only: a normal (vertical) mouse wheel scrolls sideways rows (carousels, stories, chip rows).
// Browsers only scroll horizontal rows with Shift+wheel or a trackpad, so mouse users could not move them at all.
// When the pointer is over a row that scrolls sideways but not up and down, the wheel moves the row instead of the
// page, until the row reaches its end, then the page scrolls as usual.
import { Platform } from 'react-native';

let installed = false;

function sidewaysRow(start: EventTarget | null): HTMLElement | null {
  let el = start instanceof HTMLElement ? start : null;
  while (el && el !== document.body) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const cs = getComputedStyle(el);
      const sideways = cs.overflowX === 'auto' || cs.overflowX === 'scroll';
      const vertical = (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1;
      if (sideways && !vertical) return el;
    }
    el = el.parentElement;
  }
  return null;
}

export function installWebWheel() {
  if (Platform.OS !== 'web' || installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // zoom, or already sideways (trackpad)
      const row = sidewaysRow(e.target);
      if (!row) return;
      const max = row.scrollWidth - row.clientWidth;
      const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY; // lines -> pixels
      if ((dy < 0 && row.scrollLeft <= 0) || (dy > 0 && row.scrollLeft >= max - 1)) return; // at the end: let the page scroll
      e.preventDefault();
      row.scrollBy({ left: dy, behavior: 'auto' });
    },
    { passive: false },
  );
}
