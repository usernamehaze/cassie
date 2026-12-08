// (v407) Runs one of Learn's labs in the extension's drawing card (lab.html?id=space3d), or the 3D cell and body
// explorer (lab.html?explore=animal|plant|body). The same files as the app (copied from web/ when the site is built),
// so a solar system, a world map or an animal's insides are exact, not a freehand sketch.
import { el, esc, setPremium } from './labs/kit.js';

const q = new URLSearchParams(location.search), id = q.get('id') || '', explore = q.get('explore') || '';
const main = document.querySelector('.lx'), stage = document.querySelector('.lx-stage'), panel = document.querySelector('.lx-panel');
main.dataset.lab = id || 'explore-' + explore;
document.querySelector('.lx-hint').textContent = (q.get('hint') || '').slice(0, 300);
setPremium(null); // (everything is free while paid plans wait: no 3D view limits here)

const api = { check() {}, finish: async () => null, doneToday: () => null, ask: () => Promise.reject(new Error('off')), canAsk: () => false, addCards: () => 0, openCards: null, decks: () => [], readFile: null, best: () => null, say: () => null, openExplore: (cell) => { location.search = '?explore=' + encodeURIComponent(cell); } };
const off = () => { stage.replaceChildren(el('p', 'lx-off', esc('This one couldn’t start here. Open it in Cassie’s Learn instead.'))); parent.postMessage({ cassieLab: 'off', id }, '*'); };

if (explore) {
  // the cell or body explorer fills the frame (it is its own full view, with its own buttons)
  main.hidden = true;
  import('./explore/cell3d.js').then((m) => { m.open({ cell: ['animal', 'plant', 'body'].includes(explore) ? explore : 'animal', onClose: () => parent.postMessage({ cassieLab: 'close' }, '*') }); parent.postMessage({ cassieLab: 'on', id: 'explore-' + explore }, '*'); })
    .catch(() => { main.hidden = false; off(); });
} else {
  import('./labs/labs.js').then((m) => (m.LABS || []).find((l) => l.id === id)).then((lab) => {
    if (!lab || typeof lab.mount !== 'function') return off();
    lab.mount({ stage, panel, api });
    if (!panel.children.length) document.querySelector('.lx-more').hidden = true;
    parent.postMessage({ cassieLab: 'on', id }, '*');
  }).catch(off);
}
