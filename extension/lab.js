// (v407) Runs one of Learn's labs in the extension's drawing card (lab.html?id=space3d). The same lab files as the app
// (copied from web/labs when the site is built), so a solar system or a world map is exact, not a freehand sketch.
import { el, esc, setPremium } from './labs/kit.js';

const LABS = {
  space3d: () => import('./labs/space3d.js').then((m) => m.space3dLab),
  atlas: () => import('./labs/atlas.js').then((m) => m.atlasLab),
  ptable: () => import('./labs/ptable.js').then((m) => m.ptableLab),
  solar: () => import('./labs/space.js').then((m) => (m.SPACE || []).find((l) => l.id === 'solar')),
  tectonics: () => import('./labs/earthmath.js').then((m) => (m.EARTHMATH || []).find((l) => l.id === 'tectonics')),
  daynight: () => import('./labs/earthmath.js').then((m) => (m.EARTHMATH || []).find((l) => l.id === 'daynight')),
};

const q = new URLSearchParams(location.search), id = q.get('id') || '';
const main = document.querySelector('.lx'), stage = document.querySelector('.lx-stage'), panel = document.querySelector('.lx-panel');
main.dataset.lab = id;
document.querySelector('.lx-hint').textContent = (q.get('hint') || '').slice(0, 300);
setPremium(null); // (everything is free while paid plans wait: no 3D view limits here)

const api = { check() {}, finish: async () => null, doneToday: () => null, ask: () => Promise.reject(new Error('off')), canAsk: () => false, addCards: () => 0, openCards: null, decks: () => [], readFile: null, best: () => null, say: () => null };
const off = () => { stage.replaceChildren(el('p', 'lx-off', esc('This lab couldn’t start here. Open it in Cassie’s Learn instead.'))); parent.postMessage({ cassieLab: 'off', id }, '*'); };

(LABS[id] ? LABS[id]() : Promise.resolve(null)).then((lab) => {
  if (!lab || typeof lab.mount !== 'function') return off();
  lab.mount({ stage, panel, api });
  if (!panel.children.length) document.querySelector('.lx-more').hidden = true;
  parent.postMessage({ cassieLab: 'on', id }, '*');
}).catch(off);
