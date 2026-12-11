/* More study tools (v410): the Timelines family and the thinking tools beside it.
     Cause & Effect Mapper · Parallel Timeline Comparator · Gap & Error Detective · Algorithm & Process Tracer
     Node & Link Builder · Venn & Matrix Sorter · Feynman Explainer · Proof & Step Scaffolder
   Each works without Cassie (built-in sets, checked by simple rules) and Cassie can make a set on any topic.
   The built-in facts are kept to well-established ones (dates, school science, standard proofs). */
import { el, esc, button, row, stats, shuffle, errorWords } from './kit.js';
import { TIMELINES, sheet, say, dragDrop, sourcePanel, busy, jsonIn } from './tools.js';

const plain = (t) => String(t || '').replace(/[*#`_]/g, '').trim();
const cut = (s, n) => String(s == null ? '' : s).slice(0, n);
const failed = (next) => { const e = new Error(errorWords('lab_ai_failed', { next })); e.friendly = true; return e; };

/* ================= Cause & Effect Mapper ================= */
// a chain: each step causes the next one
const CHAINS = {
  climate: { name: 'The greenhouse effect', steps: ['People burn coal, oil and gas', 'More carbon dioxide goes into the air', 'The air traps more of the heat Earth gives off', 'Average temperatures rise', 'Glaciers and ice sheets melt', 'Sea levels rise'] },
  slope: { name: 'Cutting trees on a hillside', steps: ['Trees on a hillside are cut down', 'Fewer roots hold the soil in place', 'Heavy rain washes the soil away', 'Rivers fill up with mud and silt', 'Rivers overflow more easily, so floods get worse'] },
  rice: { name: 'A typhoon and the price of rice', steps: ['A typhoon destroys rice fields', 'Less rice reaches the market', 'With demand the same, the price of rice goes up', 'Families buy less rice or switch to other food'] },
  ww1: { name: 'How World War I began (1914)', steps: ['Archduke Franz Ferdinand is shot in Sarajevo (June 28, 1914)', 'Austria-Hungary declares war on Serbia', 'Russia gets its army ready to defend Serbia', 'Germany declares war on Russia, then on France', 'Germany invades Belgium to reach France', 'Britain declares war on Germany'] },
};
const causeLab = {
  id: 'causemap', name: 'Cause & Effect Mapper', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'Link each cause to the effect it leads to and build the whole chain, from climate and floods to how World War I began.',
  words: 'cause effect chain consequences why because reasons results history science economics map',
  icon: '<rect x="4" y="8" width="14" height="10" rx="2"/><rect x="30" y="8" width="14" height="10" rx="2"/><rect x="17" y="30" width="14" height="10" rx="2"/><path d="M18 13h12M37 18l-9 12M26 30l-2 0"/><path d="M27 10l3 3-3 3"/>',
  about: 'Every step in the chain causes the next one. The causes stay in order on the left; the effects are shuffled. Drag each effect onto the cause that leads to it (or tap the effect, then the cause). When every link is right, the whole chain shows, start to end.',
  mount({ stage, panel, api }) {
    const sets = Object.fromEntries(Object.entries(CHAINS).map(([k, v]) => [k, { ...v }]));
    let key = 'climate', placed = {}, pool = [], tries = 0;
    const page = sheet(stage, 'tl-cause');
    const dd = dragDrop(page, { chip: '.ce-chip', target: '.ce-cause', drop: (c, t) => put(+c.dataset.k, +t.dataset.k) });
    const src = sourcePanel(panel, api, {
      title: 'Chain', sets, value: key, onSet: (k) => { key = k; deal(); },
      paste: (text) => {
        const steps = String(text).split('\n').map((l) => l.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '')).filter(Boolean).slice(0, 10);
        if (steps.length < 3) throw new Error('Put at least 3 steps, one per line, each causing the next.');
        src.addSet('mine' + Date.now(), { name: 'My chain (' + steps.length + ')', steps: steps.map((s) => cut(s, 160)) }); key = src.select.value; deal();
      },
      pastePlaceholder: 'One step per line, each causing the next:\nIt rains for days\nThe river rises\nLow streets flood',
      make: async (topic) => {
        const list = jsonIn(await api.ask(`Make a cause and effect chain of 4 to 6 steps for a student about "${topic}", where each step directly causes the next one. Use only facts you are sure of. Reply with ONLY a JSON array of short strings (at most 14 words each), in order.`));
        const steps = (list || []).filter((x) => typeof x === 'string' && x.trim()).map((x) => cut(x.trim(), 160));
        if (steps.length < 3) throw failed('Try another topic, or try again in a moment.');
        src.addSet('cassie' + Date.now(), { name: cut(topic, 40) + ' (by Cassie)', steps }); key = src.select.value; deal();
      },
    });
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Check my links', () => check(), 'main');
    button(r, 'Start again', () => deal());
    const r2 = row(panel);
    const explainBtn = button(r2, 'Cassie, explain the chain', async () => {
      if (!api.canAsk()) { say(fb, errorWords('lab_ai_off', { next: 'Use “Check my links” instead.' }), 'bad'); return; }
      const s = sets[key];
      try { const t = await busy(explainBtn, 'Cassie is explaining…', () => api.ask(`Explain this cause and effect chain to a student, one short sentence per link saying WHY each step leads to the next:\n${s.steps.join('\n→ ')}\nPlain text, no markdown.`)); say(fb, plain(t), ''); }
      catch (e) { say(fb, errorWords('lab_ai_failed', { next: 'Try again in a moment.' }), 'bad'); }
    });
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    function deal() { const n = sets[key].steps.length; placed = {}; tries = 0; pool = shuffle([...Array(n - 1).keys()].map((i) => i + 1), Math.random); say(fb, ''); draw(); }
    function put(effect, cause) { Object.keys(placed).forEach((c) => { if (placed[c] === effect) delete placed[c]; }); placed[cause] = effect; api.check(0); draw(); }
    function draw(checked) {
      const s = sets[key], n = s.steps.length, used = new Set(Object.values(placed));
      const done = checked && [...Array(n - 1).keys()].every((i) => placed[i] === i + 1);
      page.innerHTML = done
        ? `<p class="tl-hint">The whole chain, start to end:</p><ol class="ce-chain">${s.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`
        : `<p class="tl-hint">Each cause on the left leads to one effect. Drag an effect onto its cause, or tap the effect, then the cause.</p>
        <div class="ce-wrap"><ol class="ce-causes">${[...Array(n - 1).keys()].map((i) => {
          const e = placed[i], ok = checked && e != null ? e === i + 1 : null;
          return `<li class="ce-cause${ok === true ? ' tl-ok' : ok === false ? ' tl-bad' : ''}" data-k="${i}" role="button" tabindex="0"><span class="ce-text">${esc(s.steps[i])}</span><span class="ce-arrow" aria-hidden="true">leads to</span><span class="ce-slot">${e != null ? esc(s.steps[e]) : 'Drop the effect here'}</span></li>`;
        }).join('')}</ol>
        <div class="ce-pool" aria-label="Effects">${pool.filter((k) => !used.has(k)).map((k) => `<button type="button" class="ce-chip" data-k="${k}">${esc(s.steps[k])}</button>`).join('') || '<p class="tl-hint">Every effect is placed. Tap “Check my links”.</p>'}</div></div>`;
      const right = [...Array(n - 1).keys()].filter((i) => placed[i] === i + 1).length;
      st.set([['Links', String(n - 1)], ['Placed', String(Object.keys(placed).length)], ['Right', checked ? `${right}/${n - 1}` : '-'], ['Checks', String(tries)]]);
    }
    function check() {
      const n = sets[key].steps.length, right = [...Array(n - 1).keys()].filter((i) => placed[i] === i + 1).length;
      tries++; api.check(1); draw(true);
      if (right === n - 1) { api.check(2); api.best(-tries, `${tries} ${tries === 1 ? 'check' : 'checks'}`); say(fb, `Every link is right${tries === 1 ? ' on the first check' : ''}! Here is the whole chain.`, 'good'); }
      else say(fb, `${right} of ${n - 1} links are right. Move the red ones and check again.`, '');
    }
    deal();
    return { state: () => `linking causes to effects in "${sets[key].name}"`, destroy: () => dd.destroy() };
  },
  tries: ['Place an effect', 'Check your links', 'Get the whole chain right'],
  hints: ['Drag an effect onto the cause that leads to it.', 'Ask “what happens next because of this?” for each cause.', 'Start with the first cause: what does it lead to straight away?'],
};

/* ================= Parallel Timeline Comparator ================= */
// [sort, year label, lane (0 or 1), event]
const PARALLEL = {
  phworld: { name: 'The Philippines and the world, 1896 to 1946', lanes: ['Philippines', 'The world'], items: [
    [1896, '1896', 0, 'The Philippine Revolution against Spain begins'],
    [1898, '1898', 0, 'Philippine independence is declared in Kawit, Cavite (June 12)'],
    [1914, '1914', 1, 'World War I begins'],
    [1918, '1918', 1, 'World War I ends'],
    [1929, '1929', 1, 'The Wall Street Crash starts the Great Depression'],
    [1935, '1935', 0, 'The Commonwealth of the Philippines is set up'],
    [1939, '1939', 1, 'World War II begins in Europe'],
    [1941, '1941', 0, 'Japan attacks the Philippines (December 8)'],
    [1945, '1945', 1, 'World War II ends'],
    [1946, '1946', 0, 'The United States recognizes Philippine independence (July 4)'],
  ] },
  space: { name: 'The space race: United States and Soviet Union', lanes: ['United States', 'Soviet Union'], items: [
    [1957.8, '1957', 1, 'Sputnik 1, the first artificial satellite'],
    [1958.1, '1958', 0, 'Explorer 1, the first US satellite'],
    [1961.3, 'April 1961', 1, 'Yuri Gagarin becomes the first person in space'],
    [1961.4, 'May 1961', 0, 'Alan Shepard becomes the first American in space'],
    [1965.2, '1965', 1, 'Alexei Leonov makes the first spacewalk'],
    [1969.5, '1969', 0, 'Apollo 11 lands the first people on the Moon'],
    [1971.3, '1971', 1, 'Salyut 1, the first space station'],
    [1973.4, '1973', 0, 'Skylab, the first US space station'],
  ] },
  science: { name: 'Physics and biology discoveries', lanes: ['Physics', 'Biology'], items: [
    [1687, '1687', 0, 'Isaac Newton publishes his laws of motion and gravity'],
    [1859, '1859', 1, 'Charles Darwin publishes On the Origin of Species'],
    [1866, '1866', 1, 'Gregor Mendel publishes his pea plant experiments'],
    [1895, '1895', 0, 'Wilhelm Röntgen discovers X-rays'],
    [1905, '1905', 0, 'Albert Einstein publishes special relativity'],
    [1928, '1928', 1, 'Alexander Fleming discovers penicillin'],
    [1953, '1953', 1, 'The double helix structure of DNA is described'],
  ] },
};
const parallelLab = {
  id: 'paralleltime', name: 'Parallel Timeline Comparator', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'Two timelines side by side: put the events of both in order and see what was happening in one place while the other changed.',
  words: 'parallel timeline compare two timelines side by side history world philippines space race science chronology',
  icon: '<path d="M8 6v36M40 6v36"/><circle cx="8" cy="12" r="3"/><circle cx="8" cy="30" r="3"/><circle cx="40" cy="20" r="3"/><circle cx="40" cy="38" r="3"/><path d="M11 12h10M11 30h10M27 20h10M27 38h10" stroke-dasharray="2 3"/>',
  about: 'The events of two timelines are mixed up. Each stays in its own column, but the order runs top to bottom across both, earliest first. Move them with the arrows or by dragging, then check. The dates show when it is right, so you can see what happened at the same time.',
  mount({ stage, panel, api }) {
    const sets = Object.fromEntries(Object.entries(PARALLEL).map(([k, v]) => [k, { ...v }]));
    let key = 'phworld', order = [], checked = false, moves = 0;
    const page = sheet(stage, 'tl-par');
    const dd = dragDrop(page, { chip: '.pt-ev', target: '.pt-ev, .tl-end', drop: (c, t) => place(+c.dataset.k, t.classList.contains('tl-end') ? order.length : order.indexOf(+t.dataset.k)) });
    const src = sourcePanel(panel, api, {
      title: 'Timelines', sets, value: key, onSet: (k) => { key = k; deal(); },
      make: async (topic) => {
        const o = jsonIn(await api.ask(`Make two parallel timelines for a student about "${topic}" (for example two countries, two people or two fields over the same years). 4 or 5 events each, only events and years you are sure of, no two events in the same year. Reply with ONLY JSON: {"lanes": ["first name", "second name"], "events": [{"year": number, "lane": 0 or 1, "event": "at most 12 words"}]}`), '{');
        const ev = o && Array.isArray(o.events) ? o.events.filter((x) => x && x.event && Number.isFinite(+x.year) && (x.lane === 0 || x.lane === 1)) : [];
        if (!o || !Array.isArray(o.lanes) || o.lanes.length !== 2 || ev.length < 5) throw failed('Try another topic, or try again in a moment.');
        src.addSet('cassie' + Date.now(), { name: cut(topic, 40) + ' (by Cassie)', lanes: o.lanes.map((x) => cut(x, 24)), items: ev.map((x) => [+x.year, String(x.year), x.lane, cut(x.event, 160)]) }); key = src.select.value; deal();
      },
      makePlaceholder: 'Two things to compare, e.g. Japan and the Philippines',
    });
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Check my order', () => check(), 'main');
    button(r, 'Shuffle again', () => deal());
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    const sortedIdx = () => sets[key].items.map((x, i) => i).sort((a, b) => sets[key].items[a][0] - sets[key].items[b][0]);
    function deal() { const n = sets[key].items.length; do order = shuffle([...Array(n).keys()], Math.random); while (order.every((k, i) => k === sortedIdx()[i])); checked = false; moves = 0; say(fb, ''); draw(); }
    function place(k, to) { const from = order.indexOf(k); if (from < 0 || to < 0) return; order.splice(from, 1); order.splice(to > from ? to - 1 : to, 0, k); moves++; checked = false; api.check(0); draw(); }
    function draw() {
      const s = sets[key], right = sortedIdx();
      page.innerHTML = `<div class="pt-head"><span>${esc(s.lanes[0])}</span><span>${esc(s.lanes[1])}</span></div>
        <ol class="pt-track">${order.map((k, i) => {
          const ok = checked ? right[i] === k : null, lane = s.items[k][2];
          return `<li class="pt-ev pt-l${lane}${ok === true ? ' tl-ok' : ok === false ? ' tl-bad' : ''}" data-k="${k}" role="button" tabindex="0">
            <span class="tl-num">${i + 1}</span><span class="tl-evtext">${checked && ok ? `<b>${esc(s.items[k][1])}</b> ` : ''}${esc(s.items[k][3])}</span>
            <span class="pt-arrows"><button type="button" data-up="${i}" aria-label="Move earlier" ${i ? '' : 'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button><button type="button" data-down="${i}" aria-label="Move later" ${i < order.length - 1 ? '' : 'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></span></li>`;
        }).join('')}<li class="tl-end">Drop here to put it last</li></ol>`;
      st.set([['Events', String(order.length)], ['Moves', String(moves)], ['In place', checked ? `${order.filter((k, i) => right[i] === k).length}/${order.length}` : '-']]);
    }
    function check() {
      checked = true; draw(); api.check(1);
      const right = sortedIdx(), inPlace = order.filter((k, i) => right[i] === k).length;
      if (inPlace === order.length) { api.check(2); api.best(-moves, `${moves} moves`); say(fb, `All ${order.length} in order! Read across: the dates show what was happening in both at the same time.`, 'good'); }
      else say(fb, `${inPlace} of ${order.length} are in the right place. The green ones show their dates; move the red ones.`, '');
    }
    page.addEventListener('click', (e) => {
      const u = e.target.closest('[data-up]'), d = e.target.closest('[data-down]');
      if (u) { const i = +u.dataset.up; place(order[i], i - 1); e.stopPropagation(); }
      else if (d) { const i = +d.dataset.down; place(order[i], i + 2); e.stopPropagation(); }
    }, true);
    deal();
    return { state: () => `ordering two parallel timelines: "${sets[key].name}"`, destroy: () => dd.destroy() };
  },
  tries: ['Move an event', 'Check your order', 'Get both timelines in order'],
  hints: ['Use the arrows beside an event, or drag it.', 'Order runs across both columns, top to bottom.', 'Place the events you are surest of first, then fit the rest between them.'],
};

/* ================= Gap & Error Detective ================= */
const gapLab = {
  id: 'gapdetect', name: 'Gap & Error Detective', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'A timeline or process with a mistake in it: find the two events in the wrong place, or the step that is missing.',
  words: 'error detective find the mistake missing step gap sequence timeline process wrong order spot the error',
  icon: '<circle cx="20" cy="20" r="11"/><path d="M28 28l12 12" stroke-width="4"/><path d="M15 20h10M20 15v10" stroke-dasharray="2 2"/>',
  about: 'Each case is a real timeline or process from the Timeline Builder with something wrong. In “Out of place” two events have swapped places: tap the two that are wrong. In “Missing step” one step is gone: pick the step that fills the gap.',
  mount({ stage, panel, api }) {
    const keys = Object.keys(TIMELINES).filter((k) => TIMELINES[k].items.length >= 5);
    let key = keys[0], mode = 'swap', shown = [], wrong = [], picks = new Set(), solved = false, misses = 0, gap = 0, opts = [];
    const page = sheet(stage, 'tl-gap');
    const g = el('div', 'lab-group'); g.innerHTML = '<h4>Case</h4>'; panel.appendChild(g);
    const pick = el('select', 'tl-select'); pick.setAttribute('aria-label', 'Case');
    pick.innerHTML = keys.map((k) => `<option value="${k}">${esc(TIMELINES[k].name)}</option>`).join('');
    pick.addEventListener('change', () => { key = pick.value; deal(); }); g.appendChild(pick);
    const r0 = row(panel);
    const bSwap = button(r0, 'Out of place', () => { mode = 'swap'; deal(); }), bGap = button(r0, 'Missing step', () => { mode = 'gap'; deal(); });
    const st = stats(panel);
    const r = row(panel);
    button(r, 'New case', () => { key = keys[(keys.indexOf(key) + 1) % keys.length]; pick.value = key; deal(); }, 'main');
    button(r, 'Show me', () => reveal());
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    const sorted = () => TIMELINES[key].items.map((x, i) => i).sort((a, b) => TIMELINES[key].items[a][0] - TIMELINES[key].items[b][0]);
    function deal() {
      const right = sorted(), n = right.length;
      [bSwap, bGap].forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === (mode === 'swap'))));
      picks = new Set(); solved = false; misses = 0; say(fb, '');
      if (mode === 'swap') {
        const a = Math.floor(Math.random() * n); let b = Math.floor(Math.random() * n); while (b === a || Math.abs(b - a) < 2) b = Math.floor(Math.random() * n);
        shown = [...right]; [shown[a], shown[b]] = [shown[b], shown[a]]; wrong = [shown[a], shown[b]];
      } else {
        gap = 1 + Math.floor(Math.random() * (n - 2)); shown = right.filter((x, i) => i !== gap); wrong = [right[gap]];
        const others = keys.filter((k) => k !== key).flatMap((k) => TIMELINES[k].items.map((x) => x[2]));
        opts = shuffle([TIMELINES[key].items[right[gap]][2], ...shuffle(others, Math.random).slice(0, 2)], Math.random);
      }
      draw();
    }
    function draw() {
      const s = TIMELINES[key];
      if (mode === 'swap') {
        page.innerHTML = `<p class="tl-hint">Two of these events have swapped places. Tap the two that are in the wrong spot.</p><ol class="tl-track">${shown.map((k, i) => {
          const isW = wrong.includes(k), mark = solved ? (isW ? ' tl-bad' : '') : picks.has(k) ? (isW ? ' tl-ok' : ' tl-bad') : '';
          return `<li class="tl-ev gd-ev${mark}" data-k="${k}" role="button" tabindex="0"><span class="tl-num">${i + 1}</span><span class="tl-evtext">${solved && s.items[k][1] ? `<b>${esc(s.items[k][1])}</b> ` : ''}${esc(s.items[k][2])}${solved && isW ? `<small>belongs at #${sorted().indexOf(k) + 1}</small>` : ''}</span></li>`;
        }).join('')}</ol>`;
      } else {
        const right = sorted();
        page.innerHTML = `<p class="tl-hint">One step is missing where the question mark is. Which one goes there?</p><ol class="tl-track">${right.map((k, i) => (i === gap
          ? `<li class="tl-ev gd-gap${solved ? ' tl-ok' : ''}"><span class="tl-num">${i + 1}</span><span class="tl-evtext">${solved ? esc(s.items[k][2]) : '?'}</span></li>`
          : `<li class="tl-ev gd-fixed"><span class="tl-num">${i + 1}</span><span class="tl-evtext">${esc(s.items[k][2])}</span></li>`)).join('')}</ol>
          <div class="gd-opts">${opts.map((o, i) => `<button type="button" class="lab-btn gd-opt" data-o="${i}" ${solved ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>`;
      }
      st.set([['Mode', mode === 'swap' ? 'Out of place' : 'Missing step'], ['Misses', String(misses)], ['Solved', solved ? 'Yes' : 'Not yet']]);
    }
    function win() { solved = true; api.check(2); api.best(-misses, `${misses} ${misses === 1 ? 'miss' : 'misses'}`); say(fb, `Case solved${misses ? '' : ' with no misses'}!${mode === 'swap' && TIMELINES[key].items.some((x) => x[1]) ? ' The dates are showing.' : ''}`, 'good'); draw(); }
    function reveal() { solved = true; say(fb, mode === 'swap' ? 'The red ones were swapped. Each says where it belongs.' : 'There is the missing step.', ''); draw(); }
    page.addEventListener('click', (e) => {
      if (solved) return;
      const o = e.target.closest('.gd-opt');
      if (o) { api.check(0); api.check(1); if (opts[+o.dataset.o] === TIMELINES[key].items[wrong[0]][2]) win(); else { misses++; o.disabled = true; say(fb, 'Not that one. Read the steps before and after the gap.', 'bad'); st.set([['Mode', 'Missing step'], ['Misses', String(misses)], ['Solved', 'Not yet']]); } return; }
      const ev = e.target.closest('.gd-ev'); if (!ev) return;
      const k = +ev.dataset.k; if (picks.has(k)) return;
      api.check(0); picks.add(k);
      if (!wrong.includes(k)) { misses++; say(fb, 'That one is in its right place. Keep looking.', 'bad'); }
      else if (wrong.every((w) => picks.has(w))) { api.check(1); win(); return; }
      else say(fb, 'Found one! Now find the other.', 'good');
      draw();
    });
    deal();
    return { state: () => `solving "${TIMELINES[key].name}" in ${mode === 'swap' ? 'out of place' : 'missing step'} mode`, destroy: () => {} };
  },
  tries: ['Tap a suspect', 'Find one mistake', 'Solve a case'],
  hints: ['Read the whole list once before you tap.', 'Ask of each one: could this really come before the next?', 'In Missing step, read the steps on both sides of the gap.'],
};

/* ================= Algorithm & Process Tracer ================= */
// each trace: [what this step does, the state after it]; the start state comes first
function bubbleTrace(list) {
  const a = [...list], out = [];
  for (let end = a.length - 1; end > 0; end--) {
    let swapped = false;
    for (let i = 0; i < end; i++) {
      const before = a.join(', '), x = a[i], y = a[i + 1];
      if (x > y) { [a[i], a[i + 1]] = [y, x]; swapped = true; }
      const wrongA = [...before.split(', ')]; if (x <= y) [wrongA[i], wrongA[i + 1]] = [wrongA[i + 1], wrongA[i]];
      out.push([`Compare ${x} and ${y}. Swap them if the left one is bigger.`, a.join(', '), [wrongA.join(', ')]]);
    }
    if (!swapped) break;
  }
  return { start: list.join(', '), label: 'The list', steps: out };
}
function binaryTrace(list, target) {
  const out = []; let lo = 0, hi = list.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2), v = list[mid];
    if (v === target) { out.push([`Look at the middle of positions ${lo + 1} to ${hi + 1}: position ${mid + 1} holds ${v}.`, `Found ${target} at position ${mid + 1}`, [`Search positions ${lo + 1} to ${mid}`, `Search positions ${mid + 2} to ${hi + 1}`]]); break; }
    const nlo = v < target ? mid + 1 : lo, nhi = v < target ? hi : mid - 1;
    out.push([`Look at the middle of positions ${lo + 1} to ${hi + 1}: position ${mid + 1} holds ${v}, and we want ${target}.`, `Search positions ${nlo + 1} to ${nhi + 1}`, [v < target ? `Search positions ${lo + 1} to ${mid}` : `Search positions ${mid + 2} to ${hi + 1}`, `Found ${target} at position ${mid + 1}`]]);
    lo = nlo; hi = nhi;
  }
  return { start: `Sorted list: ${list.join(', ')}. Looking for ${target}.`, label: 'The search', steps: out };
}
function gcdTrace(a, b) {
  const out = [];
  while (b) { const q = Math.floor(a / b), r = a % b; out.push([`Divide ${a} by ${b}: ${a} = ${q} × ${b} + ${r}. Keep the divisor and the remainder.`, r ? `(${b}, ${r})` : `The GCD is ${b}`, [r ? `(${a}, ${r})` : `The GCD is ${r}`, `(${r}, ${b})`]]); a = b; b = r; }
  return { start: 'Find the greatest common divisor with Euclid’s method.', label: 'The numbers', steps: out };
}
const TRACES = {
  bubble: { name: 'Bubble sort: 5, 1, 4, 2, 8', make: () => bubbleTrace([5, 1, 4, 2, 8]) },
  binary: { name: 'Binary search for 23', make: () => binaryTrace([2, 5, 8, 12, 16, 23, 38, 56, 72, 91], 23) },
  binary2: { name: 'Binary search for 72', make: () => binaryTrace([2, 5, 8, 12, 16, 23, 38, 56, 72, 91], 72) },
  gcd: { name: 'Euclid’s GCD of 252 and 105', make: () => gcdTrace(252, 105) },
  gcd2: { name: 'Euclid’s GCD of 1071 and 462', make: () => gcdTrace(1071, 462) },
};
const tracerLab = {
  id: 'tracer', name: 'Algorithm & Process Tracer', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'Step through bubble sort, binary search and Euclid’s method one move at a time, and predict what each step does before you see it.',
  words: 'algorithm trace tracing bubble sort binary search gcd euclid steps process computer science predict state dry run',
  icon: '<rect x="6" y="6" width="12" height="8" rx="2"/><rect x="18" y="20" width="12" height="8" rx="2"/><rect x="30" y="34" width="12" height="8" rx="2"/><path d="M12 14v10h6M24 28v10h6"/>',
  about: 'A trace is the record of an algorithm running: what each step does and what everything looks like after it. Read the step, predict the result from three choices, and the tracer moves on. Every step and answer here is worked out by the tool itself, so it is always right.',
  mount({ stage, panel, api }) {
    let key = 'bubble', tr = null, i = 0, history = [], misses = 0, opts = [];
    const page = sheet(stage, 'tl-trace');
    const g = el('div', 'lab-group'); g.innerHTML = '<h4>Algorithm</h4>'; panel.appendChild(g);
    const pick = el('select', 'tl-select'); pick.setAttribute('aria-label', 'Algorithm');
    pick.innerHTML = Object.entries(TRACES).map(([k, t]) => `<option value="${k}">${esc(t.name)}</option>`).join('');
    pick.addEventListener('change', () => { key = pick.value; start(); }); g.appendChild(pick);
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Start again', () => start(), 'main');
    button(r, 'Show this step', () => { if (tr && i < tr.steps.length) advance(true); });
    const r2 = row(panel);
    const whyBtn = button(r2, 'Cassie, why this step?', async () => {
      if (!api.canAsk()) { say(fb, errorWords('lab_ai_off', { next: 'Read the step and the result beside it.' }), 'bad'); return; }
      const s = tr.steps[Math.min(i, tr.steps.length - 1)];
      try { const t = await busy(whyBtn, 'Cassie is thinking…', () => api.ask(`A student is tracing "${TRACES[key].name}". The step is: ${s[0]} The result is: ${s[1]}. In 2 or 3 short sentences, explain why the algorithm does this. Plain text.`)); say(fb, plain(t), ''); }
      catch (e) { say(fb, errorWords('lab_ai_failed', { next: 'Try again in a moment.' }), 'bad'); }
    });
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    function start() { tr = TRACES[key].make(); i = 0; history = []; misses = 0; say(fb, ''); deal(); }
    function deal() { if (i < tr.steps.length) { const s = tr.steps[i]; opts = shuffle([s[1], ...s[2].filter((w) => w !== s[1])].slice(0, 3), Math.random); } draw(); }
    function advance(shown) { history.push([tr.steps[i][0], tr.steps[i][1], shown]); i++; if (i === tr.steps.length) { api.check(2); if (!history.some((h) => h[2])) api.best(-misses, `${misses} ${misses === 1 ? 'miss' : 'misses'}`); say(fb, `Done in ${tr.steps.length} steps${misses ? `, with ${misses} ${misses === 1 ? 'miss' : 'misses'}` : ', with no misses'}.`, 'good'); } else say(fb, ''); deal(); }
    function draw() {
      const now = history.length ? history[history.length - 1][1] : tr.start, s = tr.steps[i];
      page.innerHTML = `<div class="tr-now"><span>${esc(tr.label)} now</span><b>${esc(now)}</b></div>
        ${s ? `<div class="tr-step"><span class="tl-num">${i + 1}</span><p>${esc(s[0])}</p></div><p class="tl-hint">What comes out of this step?</p>
        <div class="gd-opts">${opts.map((o, j) => `<button type="button" class="lab-btn tr-opt" data-o="${j}">${esc(o)}</button>`).join('')}</div>` : ''}
        <ol class="tr-log">${history.map((h, j) => `<li><span class="tl-num">${j + 1}</span><span>${esc(h[0])}<b>${esc(h[1])}</b></span></li>`).join('')}</ol>`;
      st.set([['Step', `${Math.min(i + 1, tr.steps.length)} of ${tr.steps.length}`], ['Misses', String(misses)]]);
    }
    page.addEventListener('click', (e) => {
      const o = e.target.closest('.tr-opt'); if (!o) return;
      api.check(0);
      if (opts[+o.dataset.o] === tr.steps[i][1]) { api.check(1); advance(false); }
      else { misses++; o.disabled = true; o.classList.add('tl-wrong'); say(fb, 'Not quite. Read the step again: what does it say to do?', 'bad'); st.set([['Step', `${i + 1} of ${tr.steps.length}`], ['Misses', String(misses)]]); }
    });
    start();
    return { state: () => `tracing ${TRACES[key].name}, at step ${i + 1}`, destroy: () => {} };
  },
  tries: ['Predict a step', 'Get a step right', 'Trace a whole algorithm'],
  hints: ['Read the step and do it in your head (or on paper).', 'Binary search always looks at the middle and throws away half.', 'In Euclid’s method, the remainder becomes the new divisor.'],
};

/* ================= Node & Link Builder (concept map) ================= */
const MAPS = {
  photo: { name: 'Photosynthesis', nodes: ['Photosynthesis', 'Sunlight', 'Chlorophyll', 'Carbon dioxide', 'Water', 'Glucose', 'Oxygen'], links: [
    [0, 'needs', 1], [2, 'absorbs', 1], [0, 'uses', 3], [0, 'uses', 4], [0, 'makes', 5], [0, 'releases', 6]] },
  water: { name: 'The water cycle', nodes: ['Sun', 'Ocean water', 'Evaporation', 'Water vapour', 'Condensation', 'Clouds', 'Precipitation'], links: [
    [0, 'heats', 1], [1, 'undergoes', 2], [2, 'makes', 3], [3, 'cools by', 4], [4, 'forms', 5], [5, 'release', 6], [6, 'returns to', 1]] },
  gov: { name: 'The Philippine government', nodes: ['Government', 'Executive', 'Legislative', 'Judicial', 'President', 'Congress', 'Supreme Court'], links: [
    [0, 'has', 1], [0, 'has', 2], [0, 'has', 3], [1, 'is headed by', 4], [2, 'is', 5], [3, 'is headed by', 6]] },
};
const mapLab = {
  id: 'conceptmap', name: 'Node & Link Builder', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'Build a concept map: tap two ideas to link them, choose the linking words, and check it against the map of how they really connect.',
  words: 'concept map mind map nodes links connections ideas relationships graph photosynthesis water cycle government',
  icon: '<circle cx="24" cy="24" r="6"/><circle cx="8" cy="10" r="4"/><circle cx="40" cy="10" r="4"/><circle cx="8" cy="38" r="4"/><circle cx="40" cy="38" r="4"/><path d="M11 13l8 7M37 13l-8 7M11 35l8-7M37 35l-8-7"/>',
  about: 'A concept map shows how ideas connect, with words on each link (“chlorophyll absorbs sunlight”). Tap one idea, then another, to link them; pick the words for the link. “Check my map” compares your links with the real ones: a link counts when it joins the right two ideas.',
  mount({ stage, panel, api }) {
    const sets = Object.fromEntries(Object.entries(MAPS).map(([k, v]) => [k, { ...v }]));
    let key = 'photo', mine = [], from = null, checked = false, checks = 0;
    const page = sheet(stage, 'tl-map');
    const src = sourcePanel(panel, api, {
      title: 'Map', sets, value: key, onSet: (k) => { key = k; reset(); },
      make: async (topic) => {
        const o = jsonIn(await api.ask(`Make a small concept map for a student about "${topic}": 5 to 7 short ideas (1 to 3 words each) and 5 to 8 links between them, each with 1 to 3 linking words. Only true links. Reply with ONLY JSON: {"nodes": ["idea", ...], "links": [[from index, "linking words", to index], ...]}`), '{');
        const nodes = o && Array.isArray(o.nodes) ? o.nodes.map((x) => cut(x, 28)).slice(0, 8) : [];
        const links = o && Array.isArray(o.links) ? o.links.filter((l) => Array.isArray(l) && nodes[l[0]] && nodes[l[2]] && l[0] !== l[2]).map((l) => [l[0], cut(l[1], 24), l[2]]) : [];
        if (nodes.length < 4 || links.length < 3) throw failed('Try another topic, or try again in a moment.');
        src.addSet('cassie' + Date.now(), { name: cut(topic, 40) + ' (by Cassie)', nodes, links }); key = src.select.value; reset();
      },
    });
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Check my map', () => check(), 'main');
    button(r, 'Clear links', () => reset());
    const r2 = row(panel);
    button(r2, 'Show the real map', () => { mine = sets[key].links.map((l) => [...l]); checked = true; say(fb, 'This is the real map. Clear it and build it again from memory.', ''); draw(); });
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    const same = (a, b) => (a[0] === b[0] && a[2] === b[2]) || (a[0] === b[2] && a[2] === b[0]);
    const verbs = () => [...new Set(sets[key].links.map((l) => l[1]))];
    function reset() { mine = []; from = null; checked = false; checks = 0; say(fb, ''); draw(); }
    function pos(i, n) { if (i === 0) return [50, 50]; const a = ((i - 1) / (n - 1)) * Math.PI * 2 - Math.PI / 2; return [50 + Math.cos(a) * 38, 50 + Math.sin(a) * 38]; }
    function draw() {
      const s = sets[key], n = s.nodes.length, P = s.nodes.map((x, i) => pos(i, n));
      page.innerHTML = `<p class="tl-hint">${from == null ? 'Tap an idea to start a link.' : `Now tap the idea that “${esc(s.nodes[from])}” links to.`}</p>
        <div class="cm-board"><svg class="cm-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${mine.map((l) => { const a = P[l[0]], b = P[l[2]], ok = checked ? s.links.some((x) => same(x, l)) : null; return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${ok === true ? 'cm-ok' : ok === false ? 'cm-bad' : ''}"/>`; }).join('')}</svg>
        ${s.nodes.map((x, i) => `<button type="button" class="cm-node${from === i ? ' tl-picked' : ''}${i === 0 ? ' cm-main' : ''}" data-n="${i}" style="left:${P[i][0]}%;top:${P[i][1]}%">${esc(x)}</button>`).join('')}</div>
        <ul class="cm-list">${mine.map((l, j) => { const ok = checked ? s.links.some((x) => same(x, l)) : null; return `<li class="${ok === true ? 'tl-ok' : ok === false ? 'tl-bad' : ''}"><span>${esc(s.nodes[l[0]])}</span>
          <select class="tl-select cm-verb" data-j="${j}" aria-label="Linking words">${verbs().map((v) => `<option${v === l[1] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>
          <span>${esc(s.nodes[l[2]])}</span><button type="button" class="cm-x" data-x="${j}" aria-label="Remove this link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`; }).join('')}</ul>`;
      const good = mine.filter((l) => s.links.some((x) => same(x, l))).length;
      st.set([['Links made', String(mine.length)], ['Real links', String(s.links.length)], ['Right', checked ? `${good}/${s.links.length}` : '-']]);
    }
    function check() {
      const s = sets[key], good = mine.filter((l) => s.links.some((x) => same(x, l))), words = good.filter((l) => s.links.some((x) => same(x, l) && x[1] === l[1])).length;
      checked = true; checks++; api.check(1); draw();
      if (good.length === s.links.length && good.length === mine.length) { api.check(2); api.best(-checks, `${checks} ${checks === 1 ? 'check' : 'checks'}`); say(fb, `Your map matches! ${words} of ${good.length} links use the same words as the real map.`, 'good'); }
      else say(fb, `${good.length} of ${s.links.length} real links found${mine.length > good.length ? `, and ${mine.length - good.length} ${mine.length - good.length === 1 ? 'link joins' : 'links join'} ideas that don’t link directly (red)` : ''}.`, '');
    }
    page.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]'); if (x) { mine.splice(+x.dataset.x, 1); checked = false; draw(); return; }
      const b = e.target.closest('.cm-node'); if (!b) return;
      const i = +b.dataset.n;
      if (from == null) { from = i; draw(); return; }
      if (from !== i && !mine.some((l) => same(l, [from, '', i]))) { mine.push([from, verbs()[0], i]); api.check(0); checked = false; }
      from = null; draw();
    });
    page.addEventListener('change', (e) => { const s = e.target.closest('.cm-verb'); if (s) { mine[+s.dataset.j][1] = s.value; checked = false; } });
    reset();
    return { state: () => `building a concept map of "${sets[key].name}" with ${mine.length} links`, destroy: () => {} };
  },
  tries: ['Make a link', 'Check your map', 'Match the whole map'],
  hints: ['Tap one idea, then the idea it connects to.', 'Read each link out loud as a sentence: does it sound true?', 'Start from the big idea in the middle.'],
};

/* ================= Venn & Matrix Sorter ================= */
const SORTS = {
  cells: { name: 'Plant cells and animal cells', cols: ['Plant cells only', 'Both', 'Animal cells only'], venn: true, items: [
    ['Cell wall', 0], ['Chloroplasts', 0], ['Large central vacuole', 0], ['Nucleus', 1], ['Cell membrane', 1], ['Mitochondria', 1], ['Ribosomes', 1], ['Centrioles (in most animal cells)', 2]] },
  division: { name: 'Mitosis and meiosis', cols: ['Mitosis only', 'Both', 'Meiosis only'], venn: true, items: [
    ['Makes 2 daughter cells', 0], ['Daughter cells match the parent cell', 0], ['Used for growth and repair', 0], ['The DNA is copied before it starts', 1], ['Has prophase, metaphase, anaphase and telophase', 1],
    ['Makes 4 daughter cells', 2], ['Crossing over happens', 2], ['Halves the number of chromosomes', 2], ['Makes sex cells (gametes)', 2]] },
  rocks: { name: 'The three kinds of rock', cols: ['Igneous', 'Sedimentary', 'Metamorphic'], items: [
    ['Granite', 0], ['Basalt', 0], ['Obsidian', 0], ['Sandstone', 1], ['Limestone', 1], ['Shale', 1], ['Marble', 2], ['Slate', 2], ['Quartzite', 2]] },
  nouns: { name: 'Common, proper and collective nouns', cols: ['Common', 'Proper', 'Collective'], items: [
    ['city', 0], ['teacher', 0], ['river', 0], ['Manila', 1], ['José Rizal', 1], ['Pacific Ocean', 1], ['flock', 2], ['team', 2], ['herd', 2]] },
};
const vennLab = {
  id: 'venn', name: 'Venn & Matrix Sorter', subject: 'tools', levels: ['elem', 'hs', 'college'], wide: true,
  blurb: 'Sort facts into a Venn diagram (what is only in one, what is in both) or a matrix of groups, then check where each one belongs.',
  words: 'venn diagram compare contrast sort classify matrix groups categories similarities differences plant animal cell mitosis meiosis rocks nouns',
  icon: '<circle cx="18" cy="24" r="13"/><circle cx="30" cy="24" r="13"/>',
  about: 'Comparing two things? A Venn diagram has a part for each and a middle for what they share. Sorting into groups? A matrix has a column for each. Drag each card to where it belongs (or tap the card, then the place), then check.',
  mount({ stage, panel, api }) {
    const sets = Object.fromEntries(Object.entries(SORTS).map(([k, v]) => [k, { ...v }]));
    let key = 'cells', where = {}, order = [], checked = false, checks = 0;
    const page = sheet(stage, 'tl-venn');
    const dd = dragDrop(page, { chip: '.vn-chip', target: '.vn-zone', drop: (c, t) => { where[+c.dataset.k] = +t.dataset.z; checked = false; api.check(0); draw(); } });
    const src = sourcePanel(panel, api, {
      title: 'Sort', sets, value: key, onSet: (k) => { key = k; deal(); },
      make: async (topic) => {
        const o = jsonIn(await api.ask(`Make a compare and sort activity for a student about "${topic}". If it compares two things, use 3 columns: "only the first", "Both", "only the second". Otherwise use 3 groups. 8 or 9 short items (at most 8 words), each true and in exactly one column. Reply with ONLY JSON: {"venn": true or false, "cols": ["", "", ""], "items": [["item", column index 0 to 2]]}`), '{');
        const items = o && Array.isArray(o.items) ? o.items.filter((x) => Array.isArray(x) && x[0] && [0, 1, 2].includes(x[1])).map((x) => [cut(x[0], 80), x[1]]) : [];
        if (!o || !Array.isArray(o.cols) || o.cols.length !== 3 || items.length < 5) throw failed('Try another topic, or try again in a moment.');
        src.addSet('cassie' + Date.now(), { name: cut(topic, 40) + ' (by Cassie)', cols: o.cols.map((x) => cut(x, 30)), venn: !!o.venn, items }); key = src.select.value; deal();
      },
    });
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Check my sorting', () => check(), 'main');
    button(r, 'Start again', () => deal());
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    function deal() { where = {}; checked = false; checks = 0; order = shuffle(sets[key].items.map((x, i) => i), Math.random); say(fb, ''); draw(); }
    function draw() {
      const s = sets[key];
      const chip = (k) => { const ok = checked ? s.items[k][1] === where[k] : null; return `<button type="button" class="vn-chip${ok === true ? ' tl-ok' : ok === false ? ' tl-bad' : ''}" data-k="${k}">${esc(s.items[k][0])}</button>`; };
      page.innerHTML = `<p class="tl-hint">Drag each card into its place, or tap the card, then the place.</p>
        <div class="vn-board${s.venn ? ' vn-is-venn' : ''}">${s.cols.map((c, z) => `<div class="vn-zone" data-z="${z}" role="button" tabindex="0" aria-label="${esc(c)}"><h5>${esc(c)}</h5>${order.filter((k) => where[k] === z).map(chip).join('')}</div>`).join('')}</div>
        <div class="vn-pool" aria-label="Cards to sort">${order.filter((k) => where[k] == null).map(chip).join('') || '<p class="tl-hint">All sorted. Tap “Check my sorting”.</p>'}</div>`;
      const right = order.filter((k) => where[k] === s.items[k][1]).length;
      st.set([['Cards', String(s.items.length)], ['Sorted', String(Object.keys(where).length)], ['Right', checked ? `${right}/${s.items.length}` : '-']]);
    }
    function check() {
      const s = sets[key], right = order.filter((k) => where[k] === s.items[k][1]).length;
      checked = true; checks++; api.check(1); draw();
      if (right === s.items.length) { api.check(2); api.best(-checks, `${checks} ${checks === 1 ? 'check' : 'checks'}`); say(fb, `Every card is in the right place${checks === 1 ? ' on the first check' : ''}!`, 'good'); }
      else say(fb, `${right} of ${s.items.length} are right. Move the red ones and check again.`, '');
    }
    deal();
    return { state: () => `sorting "${sets[key].name}"`, destroy: () => dd.destroy() };
  },
  tries: ['Sort a card', 'Check your sorting', 'Sort every card right'],
  hints: ['Drag a card to a column, or tap it, then tap the column.', 'For the middle of a Venn, ask: is this true of BOTH?', 'Sort the ones you are sure of first.'],
};

/* ================= Feynman Explainer ================= */
const syllables = (w) => { const x = w.toLowerCase().replace(/[^a-z]/g, ''); if (!x) return 0; if (x.length <= 3) return 1; const m = x.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g); return Math.max(1, m ? m.length : 1); };
// the Flesch-Kincaid grade level: 0.39 (words per sentence) + 11.8 (syllables per word) − 15.59
function readingOf(text) {
  const t = String(text || '').trim(), words = t.match(/[A-Za-z][A-Za-z'’]*/g) || [], sents = Math.max(1, (t.match(/[.!?]+(\s|$)/g) || []).length);
  if (!words.length) return null;
  const syl = words.reduce((n, w) => n + syllables(w), 0), grade = 0.39 * (words.length / sents) + 11.8 * (syl / words.length) - 15.59;
  return { words: words.length, perSentence: words.length / sents, grade: Math.max(0, grade), long: [...new Set(words.filter((w) => syllables(w) >= 4).map((w) => w.toLowerCase()))].slice(0, 12) };
}
const FEYNMAN_TOPICS = ['Photosynthesis', 'Gravity', 'Inflation', 'Electric current', 'Supply and demand', 'Osmosis', 'Compound interest', 'The water cycle'];
const feynmanLab = {
  id: 'feynman', name: 'Feynman Explainer', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'Explain a topic as if to a 12 year old. See how simple your words really are, find the gaps, and explain it again, better.',
  words: 'feynman technique explain simply teach it understand gaps plain words reading level study method',
  icon: '<circle cx="16" cy="16" r="8"/><path d="M4 42c0-8 5-13 12-13s12 5 12 13"/><path d="M30 8h14v12h-6l-4 4v-4h-4z"/>',
  about: 'The Feynman technique: if you can explain something in plain words, you understand it. 1) Pick a topic. 2) Explain it as if to a 12 year old. 3) Look for the gaps: long words, steps you skipped, parts you could not explain. 4) Fill the gaps and explain it again, simpler. The reading level uses the Flesch-Kincaid formula, which counts words per sentence and syllables per word.',
  mount({ stage, panel, api }) {
    let rounds = [];
    const page = sheet(stage, 'tl-feyn');
    page.innerHTML = `<label class="fy-l">1. Your topic<input class="tl-input fy-topic" maxlength="80" placeholder="e.g. ${esc(FEYNMAN_TOPICS[Math.floor(Math.random() * FEYNMAN_TOPICS.length)])}"></label>
      <div class="fy-chips">${FEYNMAN_TOPICS.map((t) => `<button type="button" class="lab-btn fy-chip">${esc(t)}</button>`).join('')}</div>
      <label class="fy-l">2. Explain it to a 12 year old<textarea class="tl-area fy-text" rows="7" placeholder="Use short sentences and everyday words. Give an example."></textarea></label>
      <div class="fy-out" hidden></div>`;
    const topic = page.querySelector('.fy-topic'), box = page.querySelector('.fy-text'), out = page.querySelector('.fy-out');
    if (window.CassieMic) window.CassieMic.attach(box);
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Check my explanation', () => check(), 'main');
    const r2 = row(panel);
    const gapBtn = button(r2, 'Cassie, find my gaps', async () => {
      if (!box.value.trim()) { box.focus(); return; }
      if (!api.canAsk()) { say(fb, errorWords('lab_ai_off', { next: 'Use “Check my explanation” and read it out loud to find the gaps.' }), 'bad'); return; }
      try {
        const t = await busy(gapBtn, 'Cassie is reading…', () => api.ask(`A student is using the Feynman technique on "${topic.value.trim() || 'their topic'}". Their explanation for a 12 year old:\n"""${box.value.trim().slice(0, 3000)}"""\nIn plain text, no markdown: 1) anything that is wrong (say so kindly and give the right fact), 2) the gaps: steps skipped or words a 12 year old would not know, 3) two questions a curious 12 year old would ask. Keep it short.`));
        api.check(2); say(fb, plain(t), '');
      } catch (e) { say(fb, errorWords('lab_ai_failed', { next: 'Try again in a moment.' }), 'bad'); }
    });
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    page.addEventListener('click', (e) => { const c = e.target.closest('.fy-chip'); if (c) { topic.value = c.textContent; box.focus(); } });
    const show = () => st.set([['Rounds', String(rounds.length)], ['Reading grade', rounds.length ? rounds[rounds.length - 1].grade.toFixed(1) : '-'], ['First try', rounds.length ? rounds[0].grade.toFixed(1) : '-']]);
    function check() {
      const res = readingOf(box.value);
      if (!res || res.words < 15) { say(fb, 'Write at least a few sentences first (15 words or more).', 'bad'); box.focus(); return; }
      rounds.push(res); api.check(0);
      const good = res.grade <= 7, prev = rounds[rounds.length - 2];
      out.hidden = false;
      out.innerHTML = `<h4>3. The gaps</h4><ul class="fy-list">
        <li class="${good ? 'tl-ok' : 'tl-bad'}">Reading grade ${res.grade.toFixed(1)}${good ? ': a 12 year old can follow this.' : ': aim for grade 7 or below. Use shorter sentences and words.'}</li>
        <li class="${res.perSentence <= 15 ? 'tl-ok' : 'tl-bad'}">${res.perSentence.toFixed(0)} words per sentence${res.perSentence <= 15 ? '.' : ': split the long sentences.'}</li>
        <li class="${res.long.length <= 2 ? 'tl-ok' : 'tl-bad'}">${res.long.length ? `Long words to explain or swap: ${res.long.map(esc).join(', ')}` : 'No long words. Nice and plain.'}</li>
        <li class="${/for example|like a|imagine|such as|just like/i.test(box.value) ? 'tl-ok' : 'tl-bad'}">${/for example|like a|imagine|such as|just like/i.test(box.value) ? 'You used an example or a comparison.' : 'Add an example or a comparison (“It is like…”).'}</li>
      </ul><h4>4. Explain it again, simpler</h4><p class="tl-hint">Change the red parts above, then check again.${prev ? ` Last time: grade ${prev.grade.toFixed(1)}. Now: ${res.grade.toFixed(1)}.` : ''}</p>`;
      if (good && res.long.length <= 2) { api.check(1); api.best(-res.grade, `grade ${res.grade.toFixed(1)}`); }
      say(fb, ''); show();
    }
    show();
    return { state: () => `explaining "${topic.value.trim() || 'a topic'}" simply: ${box.value.trim().slice(0, 300)}`, destroy: () => {} };
  },
  tries: ['Check an explanation', 'Get to reading grade 7 or below', 'Let Cassie find your gaps'],
  hints: ['Pick a topic, then write as if talking to a younger friend.', 'Swap each long word for a short one, or explain it.', 'Add one example from everyday life.'],
};

/* ================= Proof & Step Scaffolder ================= */
// [statement, reason]: the reasons are shuffled and dragged back to their steps
const PROOFS = {
  linear: { name: 'Solve 2x + 3 = 11', steps: [['2x + 3 = 11', 'Given'], ['2x = 8', 'Subtract 3 from both sides (subtraction property of equality)'], ['x = 4', 'Divide both sides by 2 (division property of equality)'], ['2(4) + 3 = 11, so it checks', 'Substitute the answer into the first equation']] },
  linear2: { name: 'Solve 3(x − 2) = 12', steps: [['3(x − 2) = 12', 'Given'], ['3x − 6 = 12', 'Distributive property'], ['3x = 18', 'Add 6 to both sides (addition property of equality)'], ['x = 6', 'Divide both sides by 3 (division property of equality)']] },
  even: { name: 'The sum of two even numbers is even', steps: [['Let a = 2m and b = 2n, where m and n are integers', 'Definition of an even number'], ['a + b = 2m + 2n', 'Substitution'], ['a + b = 2(m + n)', 'Distributive property (factor out 2)'], ['m + n is an integer', 'The sum of two integers is an integer'], ['So a + b is even', 'It is 2 times an integer, the definition of even']] },
  odd: { name: 'The product of two odd numbers is odd', steps: [['Let a = 2m + 1 and b = 2n + 1, where m and n are integers', 'Definition of an odd number'], ['ab = (2m + 1)(2n + 1)', 'Substitution'], ['ab = 4mn + 2m + 2n + 1', 'Multiply out the brackets'], ['ab = 2(2mn + m + n) + 1', 'Factor 2 out of the first three terms'], ['2mn + m + n is an integer', 'Sums and products of integers are integers'], ['So ab is odd', 'It is 2 times an integer plus 1, the definition of odd']] },
};
const proofLab = {
  id: 'proofsteps', name: 'Proof & Step Scaffolder', subject: 'tools', levels: ['hs', 'college'], wide: true,
  blurb: 'Every step of a solution or proof needs a reason. Match each step to the rule that allows it, from solving equations to simple number proofs.',
  words: 'proof two column proof reasons steps justify solve equation algebra properties of equality even odd number theory scaffold',
  icon: '<path d="M6 8h16M6 18h16M6 28h16M6 38h16"/><rect x="28" y="5" width="14" height="6" rx="2"/><rect x="28" y="15" width="14" height="6" rx="2"/><rect x="28" y="25" width="14" height="6" rx="2"/><rect x="28" y="35" width="14" height="6" rx="2"/>',
  about: 'A proof is a chain of steps where each step is allowed by a rule: a definition, a property, or something already shown. The steps are in order; the reasons are mixed up. Drag each reason onto its step (or tap the reason, then the step), then check.',
  mount({ stage, panel, api }) {
    const sets = Object.fromEntries(Object.entries(PROOFS).map(([k, v]) => [k, { ...v }]));
    let key = 'linear', placed = {}, pool = [], checked = false, checks = 0;
    const page = sheet(stage, 'tl-proof');
    const dd = dragDrop(page, { chip: '.pf-chip', target: '.pf-step', drop: (c, t) => { const k = +c.dataset.k; Object.keys(placed).forEach((s) => { if (placed[s] === k) delete placed[s]; }); placed[+t.dataset.s] = k; checked = false; api.check(0); draw(); } });
    const src = sourcePanel(panel, api, {
      title: 'Problem', sets, value: key, onSet: (k) => { key = k; deal(); },
      make: async (topic) => {
        const list = jsonIn(await api.ask(`Write the worked solution or proof of "${topic}" for a student as 3 to 6 steps, each with the reason (rule, property or definition) that allows it. Every step and reason must be mathematically correct. Reply with ONLY a JSON array: [["the step, at most 14 words", "the reason, at most 12 words"]]`));
        const steps = (list || []).filter((x) => Array.isArray(x) && x[0] && x[1]).map((x) => [cut(x[0], 120), cut(x[1], 100)]);
        if (steps.length < 3) throw failed('Try another problem, or try again in a moment.');
        src.addSet('cassie' + Date.now(), { name: cut(topic, 40) + ' (by Cassie)', steps }); key = src.select.value; deal();
      },
      makePlaceholder: 'A problem or a statement to prove',
    });
    const st = stats(panel);
    const r = row(panel);
    button(r, 'Check my reasons', () => check(), 'main');
    button(r, 'Start again', () => deal());
    const fb = el('p', 'tl-msg'); fb.hidden = true; panel.appendChild(fb);
    const reasonOk = (s, k) => k != null && sets[key].steps[k][1] === sets[key].steps[s][1];
    function deal() { placed = {}; checked = false; checks = 0; pool = shuffle(sets[key].steps.map((x, i) => i), Math.random); say(fb, ''); draw(); }
    function draw() {
      const s = sets[key], used = new Set(Object.values(placed));
      page.innerHTML = `<p class="tl-hint">${esc(s.name)}. Drag each reason onto its step.</p><ol class="pf-steps">${s.steps.map((x, i) => {
        const ok = checked && placed[i] != null ? reasonOk(i, placed[i]) : null;
        return `<li class="pf-step${ok === true ? ' tl-ok' : ok === false ? ' tl-bad' : ''}" data-s="${i}" role="button" tabindex="0"><span class="tl-num">${i + 1}</span><span class="pf-stmt">${esc(x[0])}</span><span class="ce-slot">${placed[i] != null ? esc(s.steps[placed[i]][1]) : 'Reason?'}</span></li>`;
      }).join('')}</ol><div class="ce-pool" aria-label="Reasons">${pool.filter((k) => !used.has(k)).map((k) => `<button type="button" class="pf-chip ce-chip" data-k="${k}">${esc(s.steps[k][1])}</button>`).join('') || '<p class="tl-hint">Every reason is placed. Tap “Check my reasons”.</p>'}</div>`;
      const right = s.steps.filter((x, i) => reasonOk(i, placed[i])).length;
      st.set([['Steps', String(s.steps.length)], ['Placed', String(used.size)], ['Right', checked ? `${right}/${s.steps.length}` : '-']]);
    }
    function check() {
      const s = sets[key], right = s.steps.filter((x, i) => reasonOk(i, placed[i])).length;
      checked = true; checks++; api.check(1); draw();
      if (right === s.steps.length) { api.check(2); api.best(-checks, `${checks} ${checks === 1 ? 'check' : 'checks'}`); say(fb, 'Every step has its reason. That is a complete proof!', 'good'); }
      else say(fb, `${right} of ${s.steps.length} reasons are right. Move the red ones and check again.`, '');
    }
    deal();
    return { state: () => `giving reasons for the steps of "${sets[key].name}"`, destroy: () => dd.destroy() };
  },
  tries: ['Place a reason', 'Check your reasons', 'Complete a proof'],
  hints: ['Look at what changed from the step before: that tells you the rule.', '“Given” is what the problem tells you at the start.', 'Doing the same thing to both sides of an equation is a property of equality.'],
};

export const TOOLS2 = [causeLab, parallelLab, gapLab, tracerLab, mapLab, vennLab, feynmanLab, proofLab];
