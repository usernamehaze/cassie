/* Animal biology labs: animal bodies in 3D (a frog, a fish, a bird and an earthworm, each system shown
   or hidden, every organ tappable, Pull apart lays the systems out), sorting animals into their groups,
   animal life cycles (complete and incomplete metamorphosis) and the hearts of fish, frogs, reptiles,
   birds and mammals with their blood going round. Everything is drawn here: no picture files. */
import { INK, DIM, FAINT, C, el, esc, canvas, group, seg, button, row, stats, dot, text, clock, rng, shuffle } from './kit.js';
import { webglOk } from './three-kit.js';

const calm = () => document.documentElement.classList.contains('lite') || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const note = (host) => { const n = el('div', 'lab-note'); host.appendChild(n); return n; };

/* ======================= Animal bodies 3D ======================= */
// Each animal is built from parts: a blob (an egg shape: centre, size) or a tube (a path, a radius).
// x runs head-ward, y up, z sideways (1 unit is about a tenth of the animal). The same parts draw the
// 3D model and the flat side view.
const SYS = {
  dig: ['Digestion', '#f0b070'],
  air: ['Breathing', '#8fd0ff'],
  blood: ['Heart and blood', '#ff6b6b'],
  nerve: ['Brain, nerves and more', '#e8d7a8'],
};
const PULL = { dig: [0, -1.5, 0.6], air: [0, 1.5, 0.6], blood: [0, 0.2, 2.0], nerve: [0, 2.9, -0.4] }; // (3D: where each system goes when pulled apart)
const PULL2 = { dig: [0, -1.6], air: [0, 1.5], blood: [0, 2.9], nerve: [0, -2.9] }; // (the side view: up and down only)
const coil = (cx, cy, cz, r, turns, len) => Array.from({ length: turns * 6 + 1 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return [cx + len * (0.5 - i / (turns * 6)), cy + Math.sin(a) * r, cz + Math.cos(a) * r]; });
const B = (c, s) => ({ c, s });
const ANIMALS = {
  frog: {
    name: 'Frog', size: 'About 8 cm long', skin: '#5f9a4a', view: [0.2, 0.5, 0], dist: 5.2,
    body: [B([0, 0.5, 0], [1.4, 0.62, 0.95]), B([1.35, 0.55, 0], [0.75, 0.45, 0.85]), B([1.45, 0.98, 0.42], [0.2, 0.2, 0.2]), B([1.45, 0.98, -0.42], [0.2, 0.2, 0.2])],
    limbs: [[[-1.0, 0.3, 0.7], [-0.4, 0.0, 1.1], [-1.3, -0.1, 1.0], [-0.6, -0.15, 1.35]], [[-1.0, 0.3, -0.7], [-0.4, 0.0, -1.1], [-1.3, -0.1, -1.0], [-0.6, -0.15, -1.35]], [[0.8, 0.3, 0.6], [0.95, -0.1, 0.8], [1.2, -0.15, 0.85]], [[0.8, 0.3, -0.6], [0.95, -0.1, -0.8], [1.2, -0.15, -0.85]]], limbR: 0.15,
    parts: [
      { id: 'gullet', name: 'Gullet', sys: 'dig', col: '#e8a3a3', tube: [[1.75, 0.5, 0], [1.25, 0.55, 0], [0.8, 0.55, 0.15]], r: 0.07, fact: 'A short tube from the mouth to the stomach. A frog swallows its food whole, and even blinks to push it down with its eyes.' },
      { id: 'stomach', name: 'Stomach', sys: 'dig', col: '#f0b28a', blobs: [B([0.45, 0.5, 0.25], [0.42, 0.17, 0.2])], fact: 'A stretchy bag where acid and enzymes start breaking down insects and worms.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.75, 0.62, -0.15], [0.42, 0.17, 0.4])], fact: 'The biggest organ inside. It makes bile to break down fat and stores food energy.' },
      { id: 'intestine', name: 'Small intestine', sys: 'dig', col: '#e6c08f', tube: coil(-0.1, 0.35, 0, 0.22, 3, 0.9), r: 0.06, fact: 'A long coiled tube where the digested food passes into the blood.' },
      { id: 'cloaca', name: 'Large intestine and cloaca', sys: 'dig', col: '#c98f6a', tube: [[-0.55, 0.35, 0], [-0.95, 0.42, 0], [-1.35, 0.45, 0]], r: 0.09, fact: 'Water is taken back here. The cloaca is one opening for waste and for eggs.' },
      { id: 'lungs', name: 'Lungs', sys: 'air', col: '#f2a0b0', blobs: [B([0.55, 0.74, 0.35], [0.35, 0.15, 0.17]), B([0.55, 0.74, -0.35], [0.35, 0.15, 0.17])], fact: 'Two simple bags. A frog gulps air into them with its throat, and also breathes through its thin, moist skin.' },
      { id: 'heart', name: 'Heart: 3 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([1.0, 0.45, 0], [0.18, 0.18, 0.18])], fact: 'Two atria and one ventricle. Blood from the lungs and from the body meet in the one ventricle, so some of it mixes.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[1.0, 0.5, 0], [0.6, 0.72, 0.05], [-0.2, 0.72, 0.05], [-1.1, 0.55, 0.05]], r: 0.04, fact: 'Carry blood away from the heart to the body, the lungs and the skin.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-1.1, 0.3, 0.12], [-0.2, 0.25, 0.12], [0.9, 0.35, 0.05]], r: 0.04, fact: 'Bring blood back to the heart.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.4, 0.62, 0.2], [0.25, 0.08, 0.1]), B([-0.4, 0.62, -0.2], [0.25, 0.08, 0.1])], fact: 'Clean waste out of the blood and make urine.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([1.55, 0.7, 0], [0.22, 0.1, 0.14])], fact: 'Small, with big parts for seeing: a frog hunts by spotting movement.' },
      { id: 'cord', name: 'Spinal cord', sys: 'nerve', col: '#f3e6c8', tube: [[1.35, 0.74, 0], [0, 0.95, 0], [-1.1, 0.82, 0]], r: 0.035, fact: 'Carries messages between the brain and the body, inside the backbone. A frog is a vertebrate.' },
    ],
  },
  fish: {
    name: 'Fish', size: 'About 30 cm long', skin: '#8aa7c4', view: [0, 0.5, 0], dist: 5.6,
    body: [B([0, 0.5, 0], [2.2, 0.8, 0.45]), B([-2.4, 0.5, 0], [0.5, 0.75, 0.06]), B([0, 1.3, 0], [0.7, 0.32, 0.04]), B([1.85, 0.75, 0.33], [0.12, 0.12, 0.08]), B([1.85, 0.75, -0.33], [0.12, 0.12, 0.08]), B([0.9, 0.05, 0.3], [0.35, 0.08, 0.2]), B([0.9, 0.05, -0.3], [0.35, 0.08, 0.2])],
    parts: [
      { id: 'gills', name: 'Gills', sys: 'air', col: '#e0525a', blobs: [0, 1, 2, 3].flatMap((i) => [B([1.5 - 0.11 * i, 0.45, 0.27], [0.05, 0.33, 0.07]), B([1.5 - 0.11 * i, 0.45, -0.27], [0.05, 0.33, 0.07])]), fact: 'Water goes in at the mouth and out over the gills. Thin, feathery gill filaments full of blood take oxygen out of the water.' },
      { id: 'bladder', name: 'Swim bladder', sys: 'air', col: '#e9e4d4', blobs: [B([-0.2, 0.85, 0], [0.9, 0.2, 0.18])], fact: 'A bag of gas the fish fills or empties to float higher or lower. Not for breathing in most fish.' },
      { id: 'heart', name: 'Heart: 2 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([1.2, 0.08, 0], [0.16, 0.14, 0.12])], fact: 'One atrium and one ventricle. It pumps blood to the gills, and from there it flows on round the body: one loop.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[1.2, 0.12, 0], [1.45, 0.3, 0], [1.5, 0.62, 0], [0.5, 0.66, 0], [-1.7, 0.55, 0]], r: 0.04, fact: 'From the heart to the gills, then on to the whole body.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-1.7, 0.35, 0.05], [0, 0.18, 0.05], [1.1, 0.06, 0]], r: 0.04, fact: 'Bring blood back to the heart.' },
      { id: 'stomach', name: 'Stomach', sys: 'dig', col: '#f0b28a', blobs: [B([0.65, 0.3, 0.1], [0.4, 0.17, 0.15])], fact: 'Most fish swallow food whole. The stomach starts breaking it down.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.95, 0.35, -0.12], [0.35, 0.17, 0.2])], fact: 'Makes bile and stores oil and energy.' },
      { id: 'intestine', name: 'Intestine', sys: 'dig', col: '#e6c08f', tube: [[0.3, 0.3, 0], [-0.1, 0.15, 0.1], [-0.5, 0.3, -0.05], [-0.9, 0.15, 0.05], [-1.35, 0.22, 0]], r: 0.07, fact: 'Takes the digested food into the blood.' },
      { id: 'kidney', name: 'Kidney', sys: 'nerve', col: '#7a2a3a', blobs: [B([0, 1.1, 0], [0.9, 0.06, 0.07])], fact: 'A long, thin kidney under the backbone cleans the blood and controls salt and water.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([1.75, 0.88, 0], [0.18, 0.09, 0.1])], fact: 'Small, with big parts for smell and sight.' },
      { id: 'line', name: 'Lateral line', sys: 'nerve', col: '#f3e6c8', tube: [[1.6, 0.62, 0.42], [0, 0.6, 0.47], [-1.9, 0.55, 0.15]], r: 0.025, fact: 'A line of sense organs down each side that feels movement in the water.' },
    ],
  },
  bird: {
    name: 'Bird', size: 'About 15 cm long', skin: '#c9a06a', view: [0.2, 1.0, 0], dist: 5.6,
    body: [B([0, 0.9, 0], [1.0, 0.75, 0.65]), B([1.15, 1.95, 0], [0.32, 0.3, 0.27]), B([-0.1, 1.1, 0.66], [0.9, 0.25, 0.08]), B([-0.1, 1.1, -0.66], [0.9, 0.25, 0.08]), B([-1.15, 1.0, 0], [0.45, 0.08, 0.3])],
    limbs: [[[0.75, 1.3, 0], [1.0, 1.75, 0]], [[1.4, 1.95, 0], [1.78, 1.88, 0]], [[0.1, 0.3, 0.25], [0.15, -0.45, 0.25]], [[0.1, 0.3, -0.25], [0.15, -0.45, -0.25]]], limbR: [0.24, 0.07, 0.05, 0.05],
    parts: [
      { id: 'trachea', name: 'Windpipe', sys: 'air', col: '#f0c4c4', tube: [[1.25, 1.9, 0], [1.0, 1.6, 0], [0.7, 1.3, 0], [0.4, 1.18, 0]], r: 0.05, fact: 'Air goes down it to the lungs. A bird’s voice box sits at the bottom, where it splits in two.' },
      { id: 'lungs', name: 'Lungs', sys: 'air', col: '#f2a0b0', blobs: [B([0.2, 1.25, 0.22], [0.3, 0.12, 0.12]), B([0.2, 1.25, -0.22], [0.3, 0.12, 0.12])], fact: 'Small and stiff. Air flows one way through them, so they take in oxygen even while the bird breathes out.' },
      { id: 'airsacs', name: 'Air sacs', sys: 'air', col: '#bfe6ff', see: 0.55, blobs: [B([-0.4, 0.95, 0.3], [0.45, 0.3, 0.22]), B([-0.4, 0.95, -0.3], [0.45, 0.3, 0.22]), B([0.6, 0.78, 0.25], [0.22, 0.18, 0.15]), B([0.6, 0.78, -0.25], [0.22, 0.18, 0.15])], fact: 'Balloons that act like bellows, pushing fresh air through the lungs. They also reach into the hollow bones and make the bird lighter.' },
      { id: 'heart', name: 'Heart: 4 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([0.45, 0.85, 0], [0.2, 0.22, 0.18])], fact: 'Two pumps side by side: one sends blood to the lungs, the other to the body. Rich and poor blood never mix, which powers flight.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[0.45, 0.95, 0.05], [0.2, 1.05, 0.08], [-0.5, 0.95, 0.08], [-1.0, 0.95, 0.05]], r: 0.04, fact: 'Carry oxygen-rich blood out to the wings and the body.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-0.9, 0.6, -0.08], [-0.2, 0.5, -0.1], [0.4, 0.75, -0.05]], r: 0.04, fact: 'Bring blood back to the heart.' },
      { id: 'gullet', name: 'Gullet and crop', sys: 'dig', col: '#e8a3a3', tube: [[1.25, 1.85, 0.05], [0.95, 1.45, 0.08], [0.55, 1.0, 0.1], [0.32, 0.72, 0.12]], r: 0.05, blobs: [B([0.88, 1.36, 0.1], [0.17, 0.14, 0.14])], fact: 'Birds have no teeth. Food goes down the gullet and is stored in the crop, a pouch, until there is room.' },
      { id: 'gizzard', name: 'Gizzard', sys: 'dig', col: '#a0523a', blobs: [B([0.05, 0.55, 0.1], [0.24, 0.2, 0.18])], fact: 'A tough, muscly stomach that grinds food, often with small stones the bird swallows. It does the work of teeth.' },
      { id: 'intestine', name: 'Intestine', sys: 'dig', col: '#e6c08f', tube: coil(-0.4, 0.6, 0, 0.16, 2, 0.7), r: 0.05, fact: 'Short, so food passes quickly and the bird stays light.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.35, 0.72, -0.2], [0.28, 0.15, 0.18])], fact: 'Makes bile and stores energy for flying.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([1.12, 2.05, 0], [0.17, 0.13, 0.14])], fact: 'Large for the body, with big parts for sight and for balance in flight.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.3, 1.22, 0.12], [0.3, 0.06, 0.07]), B([-0.3, 1.22, -0.12], [0.3, 0.06, 0.07])], fact: 'Clean the blood. Birds pass waste as a white paste, not liquid urine, which saves water and weight.' },
    ],
  },
  worm: {
    name: 'Earthworm', size: 'About 15 cm long, up to 30', skin: '#c98a8a', view: [0, 0.3, 0], dist: 6.4,
    body: [], bodyTube: [[-3, 0.3, 0], [-1.5, 0.34, 0.08], [0, 0.3, -0.06], [1.5, 0.32, 0.05], [3, 0.3, 0]], bodyR: 0.3, rings: true,
    parts: [
      { id: 'pharynx', name: 'Mouth and pharynx', sys: 'dig', col: '#e8a3a3', blobs: [B([2.72, 0.3, 0], [0.25, 0.13, 0.13])], fact: 'A muscly throat that sucks in soil and bits of dead leaves.' },
      { id: 'crop', name: 'Crop', sys: 'dig', col: '#f0b28a', blobs: [B([2.1, 0.31, 0], [0.2, 0.14, 0.14])], fact: 'Stores the food for a while.' },
      { id: 'gizzard', name: 'Gizzard', sys: 'dig', col: '#a0523a', blobs: [B([1.72, 0.31, 0], [0.18, 0.16, 0.16])], fact: 'Grinds the food with grains of sand, like a bird’s gizzard.' },
      { id: 'intestine', name: 'Intestine', sys: 'dig', col: '#c98f6a', tube: [[1.55, 0.31, 0], [0, 0.29, -0.05], [-2.9, 0.3, 0]], r: 0.1, fact: 'Runs the rest of the body. Worm droppings (castings) make soil richer.' },
      { id: 'hearts', name: 'Five pairs of hearts', sys: 'blood', col: '#d23a3a', blobs: [0, 1, 2, 3, 4].flatMap((i) => [B([2.0 + 0.11 * i, 0.3, 0.19], [0.04, 0.13, 0.04]), B([2.0 + 0.11 * i, 0.3, -0.19], [0.04, 0.13, 0.04])]), fact: 'Five pairs of muscly loops (aortic arches) squeeze blood from the top vessel to the bottom one. They work like hearts.' },
      { id: 'dorsal', name: 'Top blood vessel', sys: 'blood', col: '#ff5a5a', tube: [[2.9, 0.47, 0], [0, 0.48, -0.04], [-2.9, 0.48, 0]], r: 0.035, fact: 'Squeezes blood forward toward the head. A worm’s blood stays inside vessels: a closed system, like ours.' },
      { id: 'ventral', name: 'Bottom blood vessel', sys: 'blood', col: '#5a8cff', tube: [[2.9, 0.13, 0], [0, 0.12, -0.04], [-2.9, 0.13, 0]], r: 0.03, fact: 'Carries blood back toward the tail.' },
      { id: 'skin', name: 'Moist skin', sys: 'air', col: '#9fd8ff', see: 0.35, tube: [[-3, 0.3, 0], [-1.5, 0.34, 0.08], [0, 0.3, -0.06], [1.5, 0.32, 0.05], [3, 0.3, 0]], r: 0.315, fact: 'A worm has no lungs or gills. Oxygen passes straight through its thin, moist skin, which is why it dries out and dies in the sun.' },
      { id: 'cord', name: 'Nerve cord', sys: 'nerve', col: '#f3e6c8', tube: [[2.65, 0.08, 0], [0, 0.07, -0.04], [-2.9, 0.08, 0]], r: 0.025, blobs: [B([2.7, 0.44, 0], [0.08, 0.06, 0.08])], fact: 'A small brain near the head and a nerve cord along the belly. A worm is an invertebrate: no backbone.' },
      { id: 'clitellum', name: 'Clitellum', sys: 'nerve', col: '#d77d86', blobs: [B([1.3, 0.31, 0], [0.42, 0.34, 0.34])], fact: 'The thick band. It makes the cocoon the worm’s eggs grow in.' },
    ],
  },
  rat: {
    name: 'Rat', skin: '#8a7d72', pull: 1, size: 'About 22 cm, plus a tail as long again',
    body: [B([-0.2, 0.6, 0], [1.4, 0.55, 0.6]), B([1.5, 0.7, 0], [0.7, 0.3, 0.3])],
    limbs: [[[-1.0, 0.4, 0.45], [-0.75, 0.12, 0.5], [-1.05, 0.0, 0.5], [-0.62, -0.02, 0.52]], [[0.75, 0.3, 0.32], [0.85, 0.05, 0.35], [1.05, 0.0, 0.35]], [[-1.6, 0.5, 0], [-2.6, 0.25, 0.4], [-3.3, 0.12, 1.2], [-3.4, 0.1, 2.0]]], limbR: [0.1, 0.07, 0.05],
    parts: [
      { id: 'gullet', name: 'Gullet', sys: 'dig', col: '#e8a3a3', tube: [[1.85, 0.52, 0.05], [1.0, 0.72, 0.05], [0.35, 0.78, 0.1], [0.05, 0.72, 0.15]], r: 0.04, fact: 'Takes chewed food from the mouth to the stomach. Rats have long front teeth that never stop growing, so they gnaw to wear them down.' },
      { id: 'stomach', name: 'Stomach', sys: 'dig', col: '#f0b28a', blobs: [B([-0.05, 0.65, 0.2], [0.32, 0.22, 0.2])], fact: 'Starts breaking food down with acid. A rat cannot throw up, so it tastes new food in tiny bites first.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.12, 0.6, -0.08], [0.2, 0.36, 0.42])], fact: 'Big, with several lobes, just behind the diaphragm. It makes bile and stores energy. Rats have no gall bladder.' },
      { id: 'intestine', name: 'Small intestine', sys: 'dig', col: '#e6c08f', tube: coil(-0.55, 0.38, -0.05, 0.17, 4, 0.9), r: 0.05, fact: 'Long and coiled. Digested food passes through its wall into the blood.' },
      { id: 'caecum', name: 'Caecum', sys: 'dig', col: '#d9a36e', blobs: [B([-0.95, 0.45, 0.28], [0.32, 0.16, 0.14])], fact: 'A big pouch where helpful bacteria break down tough plant food. Ours is tiny, with the appendix on the end.' },
      { id: 'colon', name: 'Large intestine', sys: 'dig', col: '#c98f6a', tube: [[-0.85, 0.52, 0.22], [-1.15, 0.62, 0.05], [-1.55, 0.55, 0]], r: 0.06, fact: 'Takes water back from what is left, then the waste leaves the body.' },
      { id: 'trachea', name: 'Windpipe', sys: 'air', col: '#f0c4c4', tube: [[1.85, 0.56, 0], [1.4, 0.6, 0], [0.95, 0.66, 0]], r: 0.05, fact: 'Stiffened with rings of cartilage so it stays open. It splits in two, one tube to each lung.' },
      { id: 'lungs', name: 'Lungs', sys: 'air', col: '#f2a0b0', blobs: [B([0.68, 0.72, 0.26], [0.36, 0.25, 0.19]), B([0.68, 0.72, -0.26], [0.36, 0.25, 0.19])], fact: 'Spongy, full of tiny air sacs (alveoli) with blood all round them, where oxygen goes in and carbon dioxide comes out.' },
      { id: 'diaphragm', name: 'Diaphragm', sys: 'air', col: '#d98080', see: 0.55, blobs: [B([0.3, 0.6, 0], [0.05, 0.47, 0.52])], fact: 'A sheet of muscle under the lungs. It pulls down to draw air in. Only mammals have one.' },
      { id: 'heart', name: 'Heart: 4 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([0.62, 0.52, 0.05], [0.17, 0.19, 0.15])], fact: 'Like ours: two atria and two ventricles, so blood for the lungs and blood for the body never mix. A rat’s beats about 350 times a minute.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[0.62, 0.62, 0], [0.4, 0.86, 0.02], [-0.5, 0.86, 0.02], [-1.4, 0.7, 0.02]], r: 0.04, fact: 'The aorta, the biggest artery, carries oxygen rich blood from the heart down the back to the body.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-1.4, 0.4, -0.05], [-0.5, 0.4, -0.1], [0.55, 0.48, -0.03]], r: 0.045, fact: 'Bring blood back to the heart.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([1.6, 0.8, 0], [0.2, 0.11, 0.14])], fact: 'Smooth on top, not folded like ours, with large parts for smell and for the whiskers.' },
      { id: 'cord', name: 'Spinal cord', sys: 'nerve', col: '#f3e6c8', tube: [[1.45, 0.88, 0], [0.5, 1.02, 0], [-0.5, 1.0, 0], [-1.4, 0.85, 0]], r: 0.035, fact: 'Inside the backbone, carrying messages between the brain and the body.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.45, 0.84, 0.22], [0.16, 0.08, 0.1]), B([-0.35, 0.84, -0.22], [0.16, 0.08, 0.1])], fact: 'Bean shaped. They clean the blood and make urine. Rats save water by making very strong urine.' },
    ],
  },
  cow: {
    name: 'Cow', skin: '#e8e4dc', pull: 1.25, size: 'About 2.5 m long and 1.4 m tall',
    body: [B([-0.2, 2.0, 0], [1.8, 0.9, 0.78]), B([2.3, 2.3, 0], [0.7, 0.35, 0.3])],
    limbs: [[[1.15, 1.5, 0.4], [1.2, 0.9, 0.38], [1.22, 0.1, 0.38]], [[-1.4, 1.7, 0.42], [-1.65, 0.85, 0.4], [-1.5, 0.1, 0.4]], [[-1.95, 2.4, 0], [-2.15, 0.9, 0.05]]], limbR: [0.16, 0.2, 0.04],
    parts: [
      { id: 'gullet', name: 'Gullet', sys: 'dig', col: '#e8a3a3', tube: [[2.9, 1.92, 0.05], [2.4, 2.28, 0.05], [1.8, 2.32, 0.08], [1.2, 2.2, 0.15], [0.6, 2.2, 0.25]], r: 0.07, fact: 'Runs both ways in a cow: food goes down, and later comes back up to be chewed again (chewing the cud).' },
      { id: 'rumen', name: 'Rumen (stomach 1)', sys: 'dig', col: '#c9a26e', blobs: [B([-0.25, 2.0, 0.28], [0.9, 0.62, 0.42])], fact: 'The first and biggest part of the stomach, about the size of a bathtub. Billions of microbes in it break down grass, which the cow cannot digest on its own.' },
      { id: 'reticulum', name: 'Reticulum (stomach 2)', sys: 'dig', col: '#b88a5a', blobs: [B([0.7, 1.72, 0.15], [0.25, 0.25, 0.25])], fact: 'Lined like a honeycomb. It catches heavy things (even swallowed wire) and sends soft lumps of cud back up to be chewed again.' },
      { id: 'omasum', name: 'Omasum (stomach 3)', sys: 'dig', col: '#a87a4a', blobs: [B([0.45, 1.5, -0.2], [0.22, 0.22, 0.2])], fact: 'Full of thin folds like the pages of a book. It squeezes water out of the food.' },
      { id: 'abomasum', name: 'Abomasum (stomach 4)', sys: 'dig', col: '#e0a080', blobs: [B([0.0, 1.38, -0.3], [0.45, 0.18, 0.2])], fact: 'The true stomach, with acid and enzymes, like ours. It digests the food and the microbes that come with it.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.85, 2.0, -0.38], [0.25, 0.42, 0.3])], fact: 'Turns the energy the microbes make into sugar the cow can use.' },
      { id: 'intestine', name: 'Intestine', sys: 'dig', col: '#e6c08f', tube: coil(-0.85, 1.6, -0.3, 0.22, 4, 1.1), r: 0.06, fact: 'About 40 m long in a cow. Long guts help plant eaters get every bit of goodness out of grass.' },
      { id: 'trachea', name: 'Windpipe', sys: 'air', col: '#f0c4c4', tube: [[2.85, 1.86, 0], [2.3, 2.12, 0], [1.6, 2.22, 0], [1.15, 2.25, 0]], r: 0.07, fact: 'Carries air down to the lungs, held open by rings of cartilage.' },
      { id: 'lungs', name: 'Lungs', sys: 'air', col: '#f2a0b0', blobs: [B([1.0, 2.3, 0.31], [0.45, 0.42, 0.25]), B([1.0, 2.3, -0.31], [0.45, 0.42, 0.25])], fact: 'Large, to supply a big body. A resting cow breathes about 30 times a minute.' },
      { id: 'diaphragm', name: 'Diaphragm', sys: 'air', col: '#d98080', see: 0.5, blobs: [B([0.62, 2.0, 0], [0.06, 0.82, 0.72])], fact: 'A sheet of muscle between the chest and the belly that pulls air into the lungs. Every mammal has one.' },
      { id: 'heart', name: 'Heart: 4 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([1.1, 1.68, 0.05], [0.24, 0.27, 0.22])], fact: 'About the size of a football, and it beats about 60 times a minute: bigger animals have slower heartbeats.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[1.1, 1.85, 0], [0.85, 2.55, 0], [-0.5, 2.62, 0], [-1.6, 2.35, 0]], r: 0.06, fact: 'Carry oxygen rich blood out to the body. They also feed the udder, which needs a lot of blood to make milk.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-1.6, 1.85, -0.12], [-0.5, 1.75, -0.5], [0.9, 1.6, -0.05]], r: 0.06, fact: 'Bring blood back to the heart.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([2.5, 2.48, 0], [0.18, 0.12, 0.13])], fact: 'About the size of a grapefruit, folded like ours.' },
      { id: 'cord', name: 'Spinal cord', sys: 'nerve', col: '#f3e6c8', tube: [[2.35, 2.5, 0], [1.6, 2.68, 0], [0, 2.76, 0], [-1.7, 2.6, 0]], r: 0.045, fact: 'Inside the backbone, from the brain to the tail.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.75, 2.55, 0.28], [0.22, 0.1, 0.12]), B([-0.85, 2.55, -0.28], [0.22, 0.1, 0.12])], fact: 'A cow’s kidneys are lumpy, made of many small lobes, and clean the blood.' },
    ],
  },
  horse: {
    name: 'Horse', size: 'About 2.4 m long and 1.6 m tall at the shoulder', skin: '#84482a', pull: 1.25,
    body: [B([-0.2, 2.35, 0], [1.7, 0.72, 0.65]), B([1.8, 3.1, 0], [0.5, 0.45, 0.3]), B([2.5, 3.2, 0], [0.55, 0.22, 0.2])],
    limbs: [[[1.0, 2.0, 0.38], [1.08, 1.06, 0.38], [1.18, 0.16, 0.38]], [[-1.25, 2.0, 0.42], [-1.05, 1.55, 0.42], [-1.5, 1.08, 0.4], [-1.38, 0.16, 0.4]], [[-1.75, 2.5, 0], [-2.05, 1.3, 0]]], limbR: [0.12, 0.14, 0.1],
    parts: [
      { id: 'gullet', name: 'Gullet', sys: 'dig', col: '#e8a3a3', tube: [[2.45, 3.15, 0.06], [1.95, 3.0, 0.08], [1.55, 2.55, 0.1], [1.0, 2.4, 0.15], [0.62, 2.3, 0.15]], r: 0.06, fact: 'A one way street: a band of muscle at the stomach end shuts so tightly that a horse almost never can be sick.' },
      { id: 'stomach', name: 'Stomach', sys: 'dig', col: '#f0b28a', blobs: [B([0.5, 2.2, 0.15], [0.32, 0.27, 0.25])], fact: 'Small for such a big animal, about the size of a rugby ball, so a horse grazes little and often, up to 16 hours a day.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.78, 2.35, -0.3], [0.22, 0.45, 0.32])], fact: 'Makes bile, which flows straight into the gut: a horse has no gall bladder.' },
      { id: 'intestine', name: 'Small intestine', sys: 'dig', col: '#e6c08f', tube: coil(-0.1, 1.95, -0.22, 0.22, 5, 1.0), r: 0.06, fact: 'About 20 m long. Sugars, fats and proteins are taken in here.' },
      { id: 'caecum', name: 'Caecum', sys: 'dig', col: '#d9a36e', blobs: [B([-0.75, 1.95, 0.34], [0.55, 0.25, 0.22])], fact: 'A huge fermenting vat at the start of the large intestine, where microbes break down grass. A cow ferments its food before the stomach; a horse does it after.' },
      { id: 'colon', name: 'Large colon', sys: 'dig', col: '#c98f6a', tube: [[-0.6, 1.85, 0.42], [0.3, 1.8, 0.42], [0.5, 2.0, 0.36], [-0.2, 2.12, 0.44], [-1.3, 2.22, 0.1], [-1.72, 2.32, 0]], r: 0.1, fact: 'Big loops that fold back on themselves. More fermenting happens here, and water is taken back.' },
      { id: 'trachea', name: 'Windpipe', sys: 'air', col: '#f0c4c4', tube: [[2.4, 3.2, 0], [2.0, 3.05, 0], [1.6, 2.6, 0], [1.1, 2.45, 0]], r: 0.07, fact: 'A horse breathes only through its nose, never its mouth.' },
      { id: 'lungs', name: 'Lungs', sys: 'air', col: '#f2a0b0', blobs: [B([0.85, 2.6, 0.28], [0.5, 0.4, 0.24]), B([0.85, 2.6, -0.28], [0.5, 0.4, 0.24])], fact: 'Huge. A galloping horse takes one breath with every stride and moves over 1,000 litres of air a minute.' },
      { id: 'diaphragm', name: 'Diaphragm', sys: 'air', col: '#d98080', see: 0.5, blobs: [B([0.32, 2.35, 0], [0.06, 0.68, 0.6])], fact: 'The sheet of muscle that pulls air into the lungs. When a horse gallops, its guts swing against it like a piston and help it breathe.' },
      { id: 'heart', name: 'Heart: 4 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([1.0, 2.0, 0.05], [0.24, 0.27, 0.22])], fact: 'About 4 kg, ten times a human heart. It beats about 36 times a minute at rest and over 200 when racing.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[1.0, 2.15, 0], [0.8, 2.8, 0], [-0.5, 2.86, 0], [-1.6, 2.62, 0]], r: 0.06, fact: 'The aorta carries oxygen rich blood from the heart along the back to the body and the legs.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-1.6, 2.0, -0.1], [-0.5, 1.9, -0.46], [0.85, 1.95, -0.05]], r: 0.06, fact: 'Bring blood back. The hoof squeezes blood back up the leg with every step, like a second heart.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([2.12, 3.45, 0], [0.16, 0.1, 0.12])], fact: 'About the size of a large grapefruit, with big parts for movement and balance.' },
      { id: 'cord', name: 'Spinal cord', sys: 'nerve', col: '#f3e6c8', tube: [[2.0, 3.38, 0], [1.6, 2.95, 0], [1.0, 2.86, 0], [0, 2.92, 0], [-1.6, 2.84, 0]], r: 0.045, fact: 'Inside the backbone, from the brain to the tail.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.55, 2.78, 0.26], [0.2, 0.1, 0.13]), B([-0.65, 2.78, -0.26], [0.2, 0.1, 0.13])], fact: 'One is heart shaped and one is bean shaped. They clean the blood.' },
    ],
  },
  shark: {
    name: 'Shark', size: 'About 2 m long (a reef shark)', skin: '#66747f', pull: 1,
    body: [B([0.1, 0.6, 0], [2.5, 0.62, 0.48]), B([-2.9, 0.9, 0], [0.5, 0.75, 0.05]), B([-0.2, 1.5, 0], [0.4, 0.4, 0.04])],
    parts: [
      { id: 'gills', name: 'Gills: 5 slits', sys: 'air', col: '#e0525a', arches: [1.32, 0.09, 5, 0.22, 0.86, 0.22, 0.36], blobs: [0, 1, 2, 3, 4].flatMap((i) => [B([1.32 + 0.09 * i, 0.55, 0.3], [0.035, 0.3, 0.06]), B([1.32 + 0.09 * i, 0.55, -0.3], [0.035, 0.3, 0.06])]), fact: 'Five slits on each side with no cover. Many sharks must keep swimming so water flows over their gills.' },
      { id: 'heart', name: 'Heart: 2 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([1.2, 0.2, 0], [0.16, 0.13, 0.12])], fact: 'Like a fish’s: one atrium and one ventricle, pumping blood to the gills, and from there to the body.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[1.2, 0.25, 0], [1.45, 0.4, 0], [1.5, 0.78, 0], [0.5, 0.9, 0], [-2.2, 0.66, 0]], r: 0.04, fact: 'From the heart to the gills, then on round the body.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-2.2, 0.45, 0.04], [0, 0.22, 0.05], [1.1, 0.16, 0]], r: 0.04, fact: 'Bring blood back to the heart.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#c9a06a', blobs: [B([0.2, 0.45, 0], [1.1, 0.22, 0.38])], fact: 'Enormous and full of oil, up to a quarter of the shark’s weight. Oil is lighter than water, so it helps the shark float: sharks have no swim bladder.' },
      { id: 'stomach', name: 'Stomach', sys: 'dig', col: '#f0b28a', tube: [[1.05, 0.62, 0.12], [0.3, 0.6, 0.14], [-0.3, 0.5, 0.12], [-0.15, 0.36, 0.06]], r: 0.11, fact: 'A J shaped stomach. Some sharks can turn it inside out through the mouth to throw up things they should not have eaten.' },
      { id: 'valve', name: 'Spiral valve intestine', sys: 'dig', col: '#e6c08f', blobs: [B([-0.7, 0.45, 0], [0.35, 0.14, 0.14])], fact: 'A short intestine with a spiral shelf inside, like a staircase, that slows the food down so it can be taken in.' },
      { id: 'rectal', name: 'Rectal gland', sys: 'dig', col: '#a87a4a', blobs: [B([-1.05, 0.5, 0], [0.1, 0.05, 0.05])], fact: 'A small gland that gets rid of extra salt from the seawater.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([2.15, 0.7, 0], [0.15, 0.07, 0.08])], fact: 'Small, but with very large parts for smell: a shark can smell blood a long way off.' },
      { id: 'cord', name: 'Spinal cord', sys: 'nerve', col: '#f3e6c8', tube: [[2.0, 0.8, 0], [0, 0.98, 0], [-2.3, 0.66, 0]], r: 0.035, fact: 'Inside a backbone made of cartilage, not bone: a shark’s whole skeleton is cartilage, like your ears.' },
      { id: 'senses', name: 'Electric sense pores', sys: 'nerve', col: '#f6e08a', blobs: [-1, 1].flatMap((s) => [B([2.45, 0.55, 0.1 * s], [0.03, 0.03, 0.03]), B([2.35, 0.62, 0.15 * s], [0.03, 0.03, 0.03]), B([2.3, 0.48, 0.17 * s], [0.03, 0.03, 0.03])]), fact: 'Jelly filled pores on the snout feel the tiny electric signals of a heartbeat, even of a fish hiding in the sand.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.3, 0.92, 0.07], [0.9, 0.05, 0.05]), B([-0.3, 0.92, -0.07], [0.9, 0.05, 0.05])], fact: 'Long and thin under the backbone. A shark keeps a chemical called urea in its blood so seawater does not draw its water out.' },
    ],
  },
  snake: {
    name: 'Snake', size: 'About 1.5 m long (a young python)', skin: '#a8885a', pull: 0.7,
    body: [], bodyTube: [[-3.4, 0.2, 0], [-1.5, 0.2, 0], [0, 0.2, 0], [2.0, 0.2, 0], [3.6, 0.2, 0]], bodyR: 0.2,
    parts: [
      { id: 'gullet', name: 'Gullet', sys: 'dig', col: '#e8a3a3', tube: [[3.3, 0.18, -0.05], [2.4, 0.2, -0.06], [1.4, 0.2, -0.07]], r: 0.05, fact: 'Very long and stretchy. The jaws are joined by stretchy ligaments, so a snake can swallow prey wider than its head, whole.' },
      { id: 'liver', name: 'Liver', sys: 'dig', col: '#8a3b2b', blobs: [B([0.9, 0.2, -0.07], [0.6, 0.08, 0.09])], fact: 'Long and thin to fit the body, like every snake organ.' },
      { id: 'stomach', name: 'Stomach', sys: 'dig', col: '#f0b28a', blobs: [B([0.05, 0.2, -0.04], [0.38, 0.09, 0.1])], fact: 'Strong acid can digest a whole animal, bones and all, over several days.' },
      { id: 'intestine', name: 'Intestine', sys: 'dig', col: '#e6c08f', tube: [[-0.35, 0.2, 0], [-0.6, 0.15, 0.06], [-0.85, 0.23, -0.05], [-1.1, 0.15, 0.04], [-1.4, 0.2, 0]], r: 0.05, fact: 'Takes in the digested food. A python may eat only a few times a year.' },
      { id: 'trachea', name: 'Windpipe', sys: 'air', col: '#f0c4c4', tube: [[3.3, 0.22, 0.02], [2.6, 0.23, 0.04], [2.3, 0.24, 0.05]], r: 0.03, fact: 'Its opening can slide forward in the mouth, so the snake can keep breathing while it swallows a big meal.' },
      { id: 'lung', name: 'Lung: just one', sys: 'air', col: '#f2a0b0', blobs: [B([1.5, 0.25, 0.06], [0.85, 0.09, 0.09])], fact: 'Most snakes have only one working lung, the right one, long and thin. The left one is tiny or missing.' },
      { id: 'airsac', name: 'Air sac', sys: 'air', col: '#bfe6ff', see: 0.55, blobs: [B([0.25, 0.26, 0.07], [0.45, 0.07, 0.07])], fact: 'The back part of the lung is a thin bag that stores air but does not take in oxygen.' },
      { id: 'heart', name: 'Heart: 3 chambers', sys: 'blood', col: '#d23a3a', blobs: [B([2.3, 0.17, 0], [0.12, 0.08, 0.08])], fact: 'Two atria and one ventricle, with a ridge inside that keeps most of the blood apart. It can slide along a little when a big meal goes past.' },
      { id: 'artery', name: 'Arteries', sys: 'blood', col: '#ff5a5a', tube: [[2.3, 0.21, 0], [1.0, 0.31, 0], [-1.4, 0.29, 0]], r: 0.03, fact: 'Carry blood out to the long body.' },
      { id: 'vein', name: 'Veins', sys: 'blood', col: '#5a8cff', tube: [[-1.4, 0.12, 0.02], [1.0, 0.12, 0.02], [2.2, 0.15, 0]], r: 0.03, fact: 'Bring blood back to the heart.' },
      { id: 'brain', name: 'Brain', sys: 'nerve', col: '#e9c7c0', blobs: [B([3.3, 0.26, 0], [0.1, 0.05, 0.07])], fact: 'Small. A snake smells with its tongue: it flicks scent onto an organ in the roof of its mouth.' },
      { id: 'cord', name: 'Spinal cord', sys: 'nerve', col: '#f3e6c8', tube: [[3.2, 0.33, 0], [0, 0.36, 0], [-1.45, 0.35, 0]], r: 0.022, fact: 'Runs through a backbone of 200 to 400 vertebrae, each with a pair of ribs.' },
      { id: 'kidneys', name: 'Kidneys', sys: 'nerve', col: '#7a2a3a', blobs: [B([-0.9, 0.27, 0.08], [0.2, 0.04, 0.05]), B([-1.15, 0.27, -0.08], [0.2, 0.04, 0.05])], fact: 'Long, and one sits further forward than the other so they fit in the narrow body.' },
    ],
  },
};
// (v398) Domestic mammals: their organs are placed from the body's measurements (the same numbers the Blender
// model is built from, scripts/blender/animals.py), so each sits inside its animal. F: x0 the rump, x1 the front
// of the chest, yc the middle of the body's height, ry and rz half its height and width; head [x, y] and its size hr;
// neck: the mouth, then down the neck to the chest. ru: four part stomach (a ruminant); ca: how big the caecum is.
const DEFAULT_FACTS = {
  gullet: 'Takes chewed food from the mouth to the stomach, squeezed along by waves of muscle.',
  stomach: 'Breaks food down with acid and enzymes.',
  liver: 'The biggest organ inside, behind the diaphragm. It makes bile, stores energy and cleans the blood.',
  intestine: 'Long and coiled. Digested food passes through its wall into the blood.',
  caecum: 'A pouch where the small and large intestines meet. Microbes in it help break down plant food.',
  colon: 'Takes water back from what is left, then the waste leaves the body.',
  trachea: 'Stiffened with rings of cartilage so it stays open. It splits in two, one tube to each lung.',
  lungs: 'Spongy, full of tiny air sacs (alveoli) with blood all round them, where oxygen goes in and carbon dioxide comes out.',
  diaphragm: 'A sheet of muscle under the lungs. It pulls down to draw air in. Only mammals have one.',
  heart: 'Two atria and two ventricles, like ours, so blood for the lungs and blood for the body never mix.',
  artery: 'The aorta, the biggest artery, carries oxygen rich blood from the heart along the back to the body.',
  vein: 'Bring blood back to the heart.',
  brain: 'Folded on top, like ours, with a large part for smell.',
  cord: 'Inside the backbone, carrying messages between the brain and the body.',
  kidneys: 'Bean shaped. They clean the blood and make urine.',
  rumen: 'The first and biggest part of the stomach. Microbes in it break down grass and leaves, which the animal cannot digest on its own.',
  reticulum: 'Lined like a honeycomb. It sends soft lumps of cud back up to be chewed again.',
  omasum: 'Full of thin folds like the pages of a book. It squeezes water out of the food.',
  abomasum: 'The true stomach, with acid and enzymes, like ours.',
};
function mammal(o) {
  const { x0, x1, yc, ry, rz, head: [hx, hy], hr, neck, ru, ca = 1 } = o.F, L = x1 - x0;
  const u = (t) => x0 + t * L, f = (id) => (o.facts && o.facts[id]) || DEFAULT_FACTS[id];
  const P = (id, name, sys, col, g) => ({ id, name, sys, col, ...g, fact: f(id) });
  const tr = Math.max(0.025, ry * 0.07);
  const stom = u(0.5), chest = [u(0.86), yc + ry * 0.3, 0];
  const parts = [
    P('gullet', 'Gullet', 'dig', '#e8a3a3', { tube: [...neck.map((q) => [q[0], q[1] - ry * 0.04, 0.05 * rz]), [u(0.75), yc + ry * 0.15, rz * 0.1], [stom + L * 0.05, yc + ry * 0.1, rz * 0.2]], r: tr * 0.9 }),
    ...(ru ? [
      P('rumen', 'Rumen (stomach 1)', 'dig', '#c9a26e', { blobs: [B([u(0.42), yc, rz * 0.3], [L * 0.2, ry * 0.62, rz * 0.45])] }),
      P('reticulum', 'Reticulum (stomach 2)', 'dig', '#b88a5a', { blobs: [B([u(0.6), yc - ry * 0.3, rz * 0.15], [ry * 0.27, ry * 0.27, ry * 0.27])] }),
      P('omasum', 'Omasum (stomach 3)', 'dig', '#a87a4a', { blobs: [B([u(0.54), yc - ry * 0.5, -rz * 0.25], [ry * 0.24, ry * 0.24, ry * 0.22])] }),
      P('abomasum', 'Abomasum (stomach 4)', 'dig', '#e0a080', { blobs: [B([u(0.42), yc - ry * 0.62, -rz * 0.35], [L * 0.13, ry * 0.2, rz * 0.22])] }),
    ] : [P('stomach', 'Stomach', 'dig', '#f0b28a', { blobs: [B([stom, yc + ry * 0.05, rz * 0.25], [L * 0.11, ry * 0.36, rz * 0.32])] })]),
    P('liver', 'Liver', 'dig', '#8a3b2b', { blobs: [B([u(0.57), yc, -rz * 0.35], [L * 0.065, ry * 0.6, rz * 0.4])] }),
    P('intestine', 'Small intestine', 'dig', '#e6c08f', { tube: coil(u(ru ? 0.22 : 0.3), yc - ry * 0.35, -rz * 0.1, ry * 0.24, 4, L * 0.3), r: tr }),
    P('caecum', 'Caecum', 'dig', '#d9a36e', { blobs: [B([u(0.2), yc - ry * 0.15, rz * 0.42], [L * 0.09 * ca, ry * 0.2 * Math.sqrt(ca), rz * 0.2 * Math.sqrt(ca)])] }),
    P('colon', 'Large intestine', 'dig', '#c98f6a', { tube: [[u(0.3), yc - ry * 0.05, rz * 0.4], [u(0.12), yc + ry * 0.3, rz * 0.1], [x0 + L * 0.01, yc + ry * 0.2, 0]], r: tr * 1.2 }),
    P('trachea', 'Windpipe', 'air', '#f0c4c4', { tube: [...neck.map((q) => [q[0], q[1] + ry * 0.04, -0.03 * rz]), chest], r: tr }),
    P('lungs', 'Lungs', 'air', '#f2a0b0', { blobs: [B([u(0.8), yc + ry * 0.15, rz * 0.42], [L * 0.13, ry * 0.55, rz * 0.32]), B([u(0.8), yc + ry * 0.15, -rz * 0.42], [L * 0.13, ry * 0.55, rz * 0.32])] }),
    { ...P('diaphragm', 'Diaphragm', 'air', '#d98080', { blobs: [B([u(0.63), yc, 0], [Math.max(0.04, L * 0.02), ry * 0.9, rz * 0.85])] }), see: 0.55 },
    P('heart', 'Heart: 4 chambers', 'blood', '#d23a3a', { blobs: [B([u(0.8), yc - ry * 0.35, rz * 0.03], [ry * 0.3, ry * 0.34, ry * 0.28])] }),
    P('artery', 'Arteries', 'blood', '#ff5a5a', { tube: [[u(0.8), yc - ry * 0.15, 0], [u(0.72), yc + ry * 0.72, 0], [u(0.35), yc + ry * 0.76, 0], [x0 + L * 0.04, yc + ry * 0.55, 0]], r: tr }),
    P('vein', 'Veins', 'blood', '#5a8cff', { tube: [[x0 + L * 0.04, yc - ry * 0.1, -rz * 0.15], [u(0.45), yc - ry * 0.3, -rz * 0.55], [u(0.78), yc - ry * 0.3, -rz * 0.05]], r: tr }),
    P('brain', 'Brain', 'nerve', '#e9c7c0', { blobs: [B([hx - hr * 0.2, hy + hr * 0.25, 0], [hr * 0.5, hr * 0.35, hr * 0.4])] }),
    P('cord', 'Spinal cord', 'nerve', '#f3e6c8', { tube: [[hx - hr * 0.65, hy + hr * 0.15, 0], ...neck.slice(1).map((q) => [q[0] - ry * 0.05, q[1] + ry * 0.3, 0]), [u(0.75), yc + ry * 0.82, 0], [x0 + L * 0.05, yc + ry * 0.72, 0]], r: tr * 0.7 }),
    P('kidneys', 'Kidneys', 'nerve', '#7a2a3a', { blobs: [B([u(0.42), yc + ry * 0.68, rz * 0.32], [L * 0.05, ry * 0.12, rz * 0.15]), B([u(0.38), yc + ry * 0.68, -rz * 0.32], [L * 0.05, ry * 0.12, rz * 0.15])] }),
  ];
  const lg = (x, top) => [[x, top, rz * 0.6], [x + 0.05, top * 0.5, rz * 0.6], [x + 0.1, 0.08, rz * 0.6]];
  return {
    name: o.name, size: o.size, skin: o.skin, pull: o.pull || 1, breathe: 'Lungs and a diaphragm', heartTxt: '4 chambers',
    body: [B([(x0 + x1) / 2, yc, 0], [L / 2 + ry * 0.4, ry, rz]), B([hx, hy, 0], [hr * 1.6, hr, hr])],
    limbs: [lg(x1 - L * 0.12, yc - ry * 0.6), lg(x0 + L * 0.12, yc - ry * 0.6)], limbR: [ry * 0.18, ry * 0.2],
    parts,
  };
}
const MORE = {
  pig: mammal({ name: 'Pig', size: 'About 1.5 m long and 90 cm tall', skin: '#eebaa9',
    F: { x0: -1.35, x1: 1.0, yc: 1.42, ry: 0.6, rz: 0.55, head: [1.58, 1.36], hr: 0.28, neck: [[2.05, 1.08], [1.7, 1.18], [1.3, 1.32]], ca: 1.3 },
    facts: { stomach: 'One simple stomach, like ours: pigs eat plants and meat, so their insides are a lot like a human’s.', heart: 'So like a human heart in size and shape that pig heart valves are used to repair human hearts.', brain: 'Pigs are clever: they can learn their names, solve puzzles and recognise themselves in a mirror.', lungs: 'Pigs cannot sweat much, so they pant and roll in mud to keep cool.', gullet: 'Pigs root with their strong, flat snout and eat almost anything.' } }),
  dog: mammal({ name: 'Dog', size: 'About 1 m long and 57 cm tall (a Labrador)', skin: '#c89650',
    F: { x0: -1.5, x1: 0.95, yc: 1.95, ry: 0.5, rz: 0.42, head: [1.78, 2.9], hr: 0.22, neck: [[2.3, 2.7], [1.7, 2.72], [1.3, 2.45], [0.95, 2.1]], ca: 0.5 },
    facts: { brain: 'The part for smell is about 40 times bigger than ours: a dog can smell some things 10,000 times fainter than we can.', stomach: 'Stretchy, with strong acid. Dogs come from wolves, which eat big meals and then nothing for days.', caecum: 'Small and twisted: a dog eats mostly meat, which is easier to digest than grass.', lungs: 'A dog cools down by panting: air rushing over its wet tongue and airways carries heat away.', heart: 'Beats about 60 to 140 times a minute: the smaller the dog, the faster.' } }),
  cat: mammal({ name: 'Cat', size: 'About 46 cm long, plus a 30 cm tail', skin: '#9a8670',
    F: { x0: -1.35, x1: 0.85, yc: 1.56, ry: 0.36, rz: 0.31, head: [1.38, 2.1], hr: 0.22, neck: [[1.72, 1.96], [1.4, 2.0], [1.05, 1.84], [0.8, 1.6]], ca: 0.4 },
    facts: { stomach: 'A cat is a true carnivore: it must eat meat, and cannot taste sweet things at all.', intestine: 'Short, because meat is quick to digest.', caecum: 'Tiny: cats hardly eat plants.', brain: 'Great at sight in dim light and at balance: a falling cat twists to land on its feet.', heart: 'Beats about 150 times a minute.', trachea: 'Purring comes from the voice box at its top, the muscles twitching about 25 times a second.' } }),
  sheep: mammal({ name: 'Sheep', size: 'About 1.4 m long and 80 cm tall', skin: '#ebe4d4', pull: 1.15,
    F: { x0: -1.55, x1: 1.0, yc: 2.02, ry: 0.56, rz: 0.5, head: [1.62, 2.68], hr: 0.2, neck: [[1.98, 2.4], [1.6, 2.55], [1.25, 2.4], [0.95, 2.15]], ru: 1 },
    facts: { rumen: 'The first part of a sheep’s four part stomach. Microbes in it break down grass, and the sheep brings it back up to chew again (chewing the cud).', intestine: 'About 30 m long, 25 times the length of the body, to get the goodness out of grass.', brain: 'Sheep can remember 50 other sheep’s faces for years.', lungs: 'A sheep keeps cool by panting, as its wool keeps heat in.' } }),
  goat: mammal({ name: 'Goat', size: 'About 1.3 m long and 75 cm tall', skin: '#9a6a40', pull: 1.15,
    F: { x0: -1.45, x1: 0.95, yc: 2.03, ry: 0.48, rz: 0.4, head: [1.55, 2.85], hr: 0.2, neck: [[1.92, 2.48], [1.55, 2.68], [1.2, 2.5], [0.9, 2.2]], ru: 1 },
    facts: { rumen: 'The first part of a goat’s four part stomach. Goats browse on leaves, twigs and bark, and microbes here break them down.', brain: 'Curious and quick to learn. Their eyes have sideways, rectangle pupils that let them see nearly all round.', omasum: 'Smaller in a goat than in a cow, as leaves need less squeezing than wet grass.', heart: 'Beats about 70 to 90 times a minute.' } }),
  rabbit: mammal({ name: 'Rabbit', size: 'About 40 cm long', skin: '#8c6c50',
    F: { x0: -1.3, x1: 0.5, yc: 1.2, ry: 0.5, rz: 0.48, head: [1.05, 1.78], hr: 0.28, neck: [[1.42, 1.55], [1.0, 1.65], [0.62, 1.5], [0.42, 1.35]], ca: 2.4 },
    facts: { caecum: 'Huge, bigger than the stomach. Microbes there digest grass, and the rabbit eats some of its own soft droppings to get the goodness the first time missed.', stomach: 'A rabbit cannot be sick, so what goes down must go through.', gullet: 'A rabbit’s teeth never stop growing; chewing tough grass wears them down.', heart: 'Beats about 150 to 300 times a minute.', brain: 'Eyes on the sides of the head let a rabbit see almost all round, to spot danger.' } }),
};
MORE.cat.parts.find((p) => p.id === 'caecum').name = 'Caecum (small)';
Object.assign(ANIMALS, MORE);
// The Blender bodies of the cow and horse were reshaped from photos; move their insides to fit.
function refit(A, fx, fy, kx, over) {
  const pt = (q) => [fx(q[0]), fy(q[1]), q[2]];
  const bl = (o) => B(pt(o.c), [o.s[0] * kx, o.s[1], o.s[2]]);
  A.body = A.body.map(bl); A.limbs = A.limbs.map((l) => l.map(pt));
  A.parts = A.parts.map((p) => {
    const q = { ...p };
    if (q.tube) q.tube = q.tube.map(pt);
    if (q.blobs) q.blobs = q.blobs.map(bl);
    return over[p.id] ? { ...q, ...over[p.id] } : q;
  });
}
refit(ANIMALS.cow, (x) => x, (y) => y + 0.3, 1, {
  brain: { blobs: [B([2.12, 2.82, 0], [0.18, 0.12, 0.13])] },
  gullet: { tube: [[2.62, 2.02, 0.05], [2.25, 2.45, 0.05], [1.7, 2.6, 0.08], [1.2, 2.5, 0.15], [0.6, 2.5, 0.25]] },
  trachea: { tube: [[2.58, 2.0, 0], [2.2, 2.5, 0], [1.6, 2.62, 0], [1.15, 2.55, 0]] },
  cord: { tube: [[2.0, 2.92, 0], [1.6, 3.0, 0], [0, 3.06, 0], [-1.7, 2.9, 0]] },
});
refit(ANIMALS.horse, (x) => (x + 0.3) * 0.815 - 0.3, (y) => y + 0.15, 0.815, {
  brain: { blobs: [B([1.98, 3.92, 0], [0.16, 0.1, 0.12])] },
  gullet: { tube: [[2.45, 3.3, 0.06], [2.02, 3.58, 0.06], [1.7, 3.38, 0.08], [1.4, 3.0, 0.1], [1.05, 2.62, 0.12], [0.62, 2.5, 0.15], [0.35, 2.42, 0.15]] },
  trachea: { tube: [[2.4, 3.25, 0], [1.98, 3.52, 0], [1.64, 3.28, 0], [1.32, 2.9, 0], [0.92, 2.66, 0]] },
  cord: { tube: [[1.9, 3.92, 0], [1.7, 3.7, 0], [1.42, 3.36, 0], [1.08, 3.0, 0], [0.6, 2.98, 0], [0, 3.02, 0], [-1.5, 2.95, 0]] },
});
ANIMALS.chicken = { ...ANIMALS.bird, name: 'Chicken', size: 'About 40 cm tall (a hen)', skin: '#b5773a', breathe: 'Lungs with air sacs', heartTxt: '4 chambers',
  parts: ANIMALS.bird.parts.map((p) => ({ ...p, fact: { gizzard: 'A hen swallows grit (small stones) that stay in the gizzard and grind her food, as she has no teeth.', gullet: 'Food is stored in the crop, a pouch at the bottom of the neck; you can see it bulge after a hen eats.', heart: 'Beats about 300 times a minute.', airsacs: 'Nine air sacs push air through the lungs, like in all birds, even though chickens can only flutter.', intestine: 'Longer than a sparrow’s, as a hen eats seeds and plants.', kidneys: 'Waste comes out as white paste with the droppings, saving water.' }[p.id] || p.fact })) };
// where an animal's parts are, flat (for the side view and its taps)
export function animalParts(kind) { return ANIMALS[kind].parts.map((p) => ({ id: p.id, name: p.name, sys: p.sys })); }

const animalBodyLab = {
  id: 'animal-body', name: 'Animal bodies 3D', subject: 'biology', levels: ['elem', 'hs'], three: true,
  topic: 'animal organ systems compared: digestion, breathing, circulation and nerves in a frog, a fish, a bird, an earthworm, a rat, a cow, a horse, a shark, a snake, a dog, a cat, a rabbit, a pig, a sheep, a goat and a chicken; domestic animals, pets and farm animals; vertebrates and invertebrates; mammals and the diaphragm; the cow’s four part stomach',
  blurb: 'Sixteen animals, from an earthworm to a horse, with farm animals and pets, inside and out. Show each system, tap any organ, pull them apart.',
  words: 'animal body organs dissection frog fish bird earthworm worm rat mouse cow horse shark snake dog puppy cat kitten rabbit bunny pig sheep lamb goat chicken hen farm pet domestic reptile mammal diaphragm rumen ruminant caecum cartilage spiral valve gills lungs air sacs heart chambers gizzard crop digestion breathing circulation vertebrate invertebrate zoology',
  icon: '<ellipse cx="22" cy="26" rx="15" ry="9"/><circle cx="36" cy="20" r="5"/><circle cx="37" cy="19" r="1"/><path d="M12 33l-5 6M20 35l-2 7M30 33l3 6"/><circle cx="24" cy="25" r="3"/>',
  tries: ['Count the chambers in a frog’s heart', 'Find where a fish takes oxygen from the water', 'Find the bird’s air sacs'],
  hints: ['Pick Frog, then tap the heart (under Heart and blood). The name says how many chambers.', 'Pick Fish and look under Breathing: the red, feathery parts behind the head.', 'Pick Bird and tap the pale blue balloons under Breathing.'],
  about: 'The models are simplified: each organ is in roughly its real place and size, so you can compare animals, not count every part. Real animals have more organs (the spleen, the pancreas, the reproductive organs) and more blood vessels than shown.\nEvery animal here but the earthworm is a vertebrate, with a backbone and a spinal cord (the shark’s skeleton is cartilage). The rat, the dog, the cat, the rabbit, the pig, the cow, the horse, the sheep and the goat are mammals: fur, milk for their young, and a diaphragm for breathing. Plant eaters need microbes to digest grass: the cow, the sheep and the goat keep them in a four part stomach, the horse and the rabbit in a huge caecum. Meat eaters like the cat have a short gut and a tiny caecum; the pig and the dog eat both, much like us. The earthworm is an invertebrate: its nerve cord runs along its belly.\nBreathing is done in many ways here: gills (fish, shark), simple lungs plus the skin (frog), lungs with air sacs (bird, chicken), lungs worked by a diaphragm (the mammals), one long lung (snake) and the skin alone (earthworm).',
  mount({ stage, panel, api }) {
    let kind = 'frog', pulled = false, picked = '', R3 = null, dead = false, seeIn = true;
    const on = { dig: 1, air: 1, blood: 1, nerve: 1 };
    const scale = { s: 1, ox: 0, oy: 0 };
    // the flat side view (also what shows until the 3D is ready, and where 3D can't show)
    const cv = canvas(stage, (ctx, w, h) => {
      if (R3) return;
      const A = ANIMALS[kind], pts = [...A.body.map((b) => b.c), ...(A.bodyTube || [])];
      const xs = pts.map((p) => p[0]), minX = Math.min(...xs) - 0.8, maxX = Math.max(...xs) + 0.8;
      const span = pulled ? 7.5 * (A.pull || 1) : 3.6 * (A.pull || 1), s = Math.min((w - 40) / (maxX - minX), (h - 60) / span);
      scale.s = s; scale.ox = w / 2 - ((minX + maxX) / 2) * s; scale.oy = h / 2 + 0.6 * s;
      const X = (x) => scale.ox + x * s, Y = (y) => scale.oy - y * s;
      if (!pulled) {
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.strokeStyle = A.skin; ctx.lineWidth = 2;
        A.body.forEach((b) => { ctx.beginPath(); ctx.ellipse(X(b.c[0]), Y(b.c[1]), b.s[0] * s, b.s[1] * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
        (A.limbs || []).forEach((l, i) => { ctx.lineWidth = 2 * (Array.isArray(A.limbR) ? A.limbR[i] : A.limbR) * s; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineCap = 'round'; ctx.beginPath(); l.forEach((p, j) => (j ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke(); });
        if (A.bodyTube) { ctx.lineWidth = 2 * A.bodyR * s; ctx.strokeStyle = 'rgba(201,138,138,.35)'; ctx.lineCap = 'round'; ctx.beginPath(); A.bodyTube.forEach((p, j) => (j ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke(); }
      }
      A.parts.forEach((p) => {
        if (!on[p.sys]) return;
        const ps = A.pull || 1, d = pulled ? PULL2[p.sys] : [0, 0], dx = d[0] * ps, dy = d[1] * ps;
        ctx.globalAlpha = p.see || 1;
        ctx.fillStyle = p.col; ctx.strokeStyle = p.id === picked ? '#fff' : 'rgba(0,0,0,.35)'; ctx.lineWidth = p.id === picked ? 3 : 1;
        if (p.tube) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, 2 * p.r * s); ctx.strokeStyle = p.col; ctx.beginPath(); p.tube.forEach((q, j) => (j ? ctx.lineTo(X(q[0] + dx), Y(q[1] + dy)) : ctx.moveTo(X(q[0] + dx), Y(q[1] + dy)))); ctx.stroke(); }
        (p.blobs || []).forEach((b) => { if (b.c[2] < -0.05) return; ctx.beginPath(); ctx.ellipse(X(b.c[0] + dx), Y(b.c[1] + dy), Math.max(3, b.s[0] * s), Math.max(3, b.s[1] * s), 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = p.id === picked ? '#fff' : 'rgba(0,0,0,.35)'; ctx.lineWidth = p.id === picked ? 3 : 1; ctx.stroke(); });
        ctx.globalAlpha = 1;
      });
      if (pulled) Object.entries(PULL2).forEach(([k, d]) => { if (on[k]) text(ctx, SYS[k][0], 14, Y(d[1] * (A.pull || 1) + 0.5) , SYS[k][1]); });
      text(ctx, `${A.name}, from the side. Tap a part.`, w / 2, h - 14, DIM, 'center');
    });
    function hitFlat(x, y) {
      const A = ANIMALS[kind], s = scale.s; let best = null, bd = 18;
      A.parts.forEach((p) => {
        if (!on[p.sys]) return;
        const d = pulled ? PULL2[p.sys].map((q) => q * (A.pull || 1)) : [0, 0];
        const pts = [...(p.blobs || []).map((b) => b.c), ...(p.tube || [])];
        pts.forEach((q) => { const px = scale.ox + (q[0] + d[0]) * s, py = scale.oy - (q[1] + d[1]) * s, dd = Math.hypot(px - x, py - y); if (dd < bd) { bd = dd; best = p.id; } });
      });
      return best;
    }
    cv.c.addEventListener('click', (e) => { if (R3) return; const r = cv.c.getBoundingClientRect(), id = hitFlat(e.clientX - r.left, e.clientY - r.top); if (id) pick(id); });
    if (webglOk()) import('./animals3d.js').then((m) => m.animal3d(stage, (id) => pick(id), { ANIMALS, PULL, calm })).then((r) => { if (dead) { r.destroy(); return; } R3 = r; cv.c.style.display = 'none'; R3.skin(seeIn); R3.show(kind); R3.systems(on); R3.pullApart(pulled); }).catch(() => { /* the side view stays */ });

    const pickA = seg(group(panel, 'Animal'), { options: [['frog', 'Frog'], ['fish', 'Fish'], ['bird', 'Bird'], ['worm', 'Worm'], ['rat', 'Rat'], ['shark', 'Shark'], ['snake', 'Snake'], ['dog', 'Dog'], ['cat', 'Cat'], ['rabbit', 'Rabbit'], ['pig', 'Pig'], ['cow', 'Cow'], ['horse', 'Horse'], ['sheep', 'Sheep'], ['goat', 'Goat'], ['chicken', 'Hen']], value: kind, onChange: (v) => { kind = v; picked = ''; info.innerHTML = ''; if (R3) { R3.show(kind); R3.systems(on); R3.pullApart(pulled); } report(); } });
    pickA.el.querySelectorAll('button').forEach((b) => { b.style.paddingLeft = b.style.paddingRight = '6px'; });
    seg(group(panel, 'Skin'), { options: [['see', 'See inside'], ['on', 'Skin on']], value: 'see', onChange: (v) => { seeIn = v === 'see'; if (R3) R3.skin(seeIn); } });
    const g = group(panel, 'Show (tap to hide)');
    const r0 = row(g, 'lab-row-btns'), sysBtn = {};
    Object.entries(SYS).forEach(([k, [name]]) => { const b = button(r0, name, () => { on[k] = on[k] ? 0 : 1; b.setAttribute('aria-pressed', String(!!on[k])); b.textContent = on[k] ? name : `${name}: hidden`; if (R3) R3.systems(on); report(); }); b.setAttribute('aria-pressed', 'true'); b.dataset.sys = k; sysBtn[k] = b; });
    const r1 = row(panel, 'lab-row-btns');
    const pullBtn = button(r1, 'Pull apart', () => { pulled = !pulled; pullBtn.textContent = pulled ? 'Put back together' : 'Pull apart'; if (R3) R3.pullApart(pulled); report(); }, 'main');
    const info = note(panel);
    const st = stats(panel);
    function pick(id) {
      picked = id;
      const p = ANIMALS[kind].parts.find((x) => x.id === id);
      if (!p) return;
      info.innerHTML = `<strong>${esc(p.name)}</strong> <span style="color:${SYS[p.sys][1]}">(${esc(SYS[p.sys][0])})</span><br>${esc(p.fact)}`;
      if (R3) R3.pick(id);
      if (kind === 'frog' && id === 'heart') api.check(0);
      if (kind === 'fish' && id === 'gills') api.check(1);
      if (kind === 'bird' && id === 'airsacs') api.check(2);
      report();
    }
    function report() {
      const A = ANIMALS[kind];
      const breathe = { frog: 'Lungs and skin', fish: 'Gills', bird: 'Lungs with air sacs', worm: 'Skin only', rat: 'Lungs and a diaphragm', cow: 'Lungs and a diaphragm', horse: 'Lungs and a diaphragm', shark: 'Gills (5 slits a side)', snake: 'One long lung' }[kind] || A.breathe;
      const heart = { frog: '3 chambers', fish: '2 chambers', bird: '4 chambers', worm: '5 pairs of arches', rat: '4 chambers', cow: '4 chambers', horse: '4 chambers', shark: '2 chambers', snake: '3 chambers' }[kind] || A.heartTxt;
      st.set([['Animal', A.name], ['Backbone', kind === 'worm' ? 'No (invertebrate)' : kind === 'shark' ? 'Yes, made of cartilage' : 'Yes (vertebrate)'], ['Breathes with', breathe], ['Heart', heart], ['Real size', A.size]]);
      cv.redraw();
    }
    report();
    return {
      state: () => `looking at the ${ANIMALS[kind].name.toLowerCase()}${pulled ? ', pulled apart' : ''}; showing ${Object.keys(SYS).filter((k) => on[k]).map((k) => SYS[k][0].toLowerCase()).join(', ') || 'no systems'}${picked ? `; picked the ${ANIMALS[kind].parts.find((p) => p.id === picked).name.toLowerCase()}` : ''}`,
      destroy: () => { dead = true; if (R3) R3.destroy(); cv.destroy(); },
    };
  },
};

/* ======================= Classify animals ======================= */
const VERT = [['mammal', 'Mammals', 'hair or fur, feed their young milk'], ['bird', 'Birds', 'feathers, eggs with hard shells'], ['reptile', 'Reptiles', 'dry scaly skin, eggs with leathery shells'], ['amphibian', 'Amphibians', 'moist skin, young live in water'], ['fish', 'Fish', 'gills, fins, live in water']];
const INVERT = [['insect', 'Insects', '6 legs, 3 body parts'], ['arachnid', 'Arachnids', '8 legs, 2 body parts'], ['crustacean', 'Crustaceans', 'hard shell, many legs, most have gills'], ['mollusc', 'Molluscs', 'soft body, many with a shell'], ['annelid', 'Segmented worms', 'soft body in rings']];
// [name, group, clues, why, tricky]
const CRITTERS = [
  ['Carabao', 'mammal', ['Has hair', 'Feeds its calf milk', 'Breathes with lungs'], 'Hair and milk for its young make it a mammal.'],
  ['Philippine eagle', 'bird', ['Has feathers', 'Lays eggs with hard shells', 'Has a beak, no teeth'], 'Feathers make it a bird. Only birds have feathers.'],
  ['Philippine tarsier', 'mammal', ['Has soft fur', 'Feeds its baby milk', 'Huge eyes for hunting at night'], 'Fur and milk: a mammal, one of the smallest primates.'],
  ['Whale shark', 'fish', ['Breathes with gills', 'Has fins', 'Skeleton of cartilage'], 'Despite the name and its size, it breathes with gills: a fish, the biggest fish alive.', 1],
  ['Dolphin', 'mammal', ['Breathes air through a blowhole', 'Feeds its calf milk', 'Lives in the sea'], 'It lives in the sea like a fish, but breathes air and feeds its calf milk: a mammal.', 1],
  ['Fruit bat', 'mammal', ['Has fur', 'Feeds its young milk', 'Flies on wings of skin'], 'It flies, but has fur and makes milk, not feathers: a mammal.', 1],
  ['Penguin', 'bird', ['Has feathers', 'Lays eggs', 'Cannot fly, swims instead'], 'It cannot fly, but it has feathers and lays eggs: a bird.', 1],
  ['Platypus', 'mammal', ['Has fur', 'Feeds its young milk', 'Lays eggs'], 'It lays eggs, but has fur and feeds milk: one of the few egg-laying mammals.', 1],
  ['Saltwater crocodile', 'reptile', ['Dry, scaly skin', 'Lays eggs on land', 'Breathes with lungs'], 'Dry scales and eggs laid on land make it a reptile.'],
  ['Green sea turtle', 'reptile', ['Scaly skin and a shell', 'Comes ashore to lay eggs', 'Breathes air'], 'It lives in the sea but has scales, breathes air and lays its eggs on the beach: a reptile.', 1],
  ['Philippine cobra', 'reptile', ['Dry, scaly skin', 'Lays eggs', 'No legs'], 'No legs, but scaly skin and lungs: a reptile.'],
  ['Common frog', 'amphibian', ['Moist skin, no scales', 'Lays eggs in water', 'Young are tadpoles with gills'], 'Moist skin and young that grow in water: an amphibian.'],
  ['Newt', 'amphibian', ['Moist skin', 'Lays eggs in water', 'Lives on land and in water'], 'It looks like a lizard, but has moist skin and lays eggs in water: an amphibian.', 1],
  ['Seahorse', 'fish', ['Breathes with gills', 'Has small fins', 'Swims upright'], 'It looks like a tiny horse, but breathes with gills and has fins: a fish.', 1],
  ['Milkfish (bangus)', 'fish', ['Breathes with gills', 'Has fins and scales', 'Lives in water'], 'Gills, fins and scales: a fish.'],
  ['Garden spider', 'arachnid', ['8 legs', '2 body parts', 'No antennae'], 'Eight legs and two body parts: an arachnid, not an insect.'],
  ['Butterfly', 'insect', ['6 legs', '3 body parts', 'Antennae and wings'], 'Six legs and three body parts: an insect.'],
  ['Ant', 'insect', ['6 legs', '3 body parts', 'Antennae'], 'Six legs and three body parts: an insect.'],
  ['Scorpion', 'arachnid', ['8 legs', '2 body parts', 'Claws and a stinger'], 'It has claws like a crab, but eight legs and two body parts: an arachnid.', 1],
  ['Mud crab', 'crustacean', ['Hard shell', '10 legs, 2 with claws', 'Breathes with gills'], 'A hard shell, many legs and gills: a crustacean.'],
  ['Shrimp', 'crustacean', ['Hard shell', 'Many legs', 'Two pairs of antennae'], 'A hard shell and many legs: a crustacean.'],
  ['Garden snail', 'mollusc', ['Soft body', 'A shell on its back', 'Moves on one muscly foot'], 'A soft body and a shell: a mollusc.'],
  ['Octopus', 'mollusc', ['Soft body, no shell', '8 arms', 'No bones at all'], 'It has eight arms, but it is not a spider: a soft body makes it a mollusc, like a snail.', 1],
  ['Earthworm', 'annelid', ['Soft body in rings', 'No legs', 'Breathes through its skin'], 'A body made of rings: a segmented worm.'],
  ['Leech', 'annelid', ['Soft body in rings', 'Suckers at both ends', 'No legs'], 'A ringed body: a segmented worm, like the earthworm.'],
];
export const CLASSIFY = { VERT, INVERT, CRITTERS };
const classifyLab = {
  id: 'classify-animals', name: 'Classify animals', subject: 'biology', levels: ['elem', 'hs'],
  topic: 'classifying animals: vertebrates and invertebrates; mammals, birds, reptiles, amphibians and fish; insects, arachnids, crustaceans, molluscs and segmented worms',
  blurb: 'Read the clues, then sort each animal: backbone or not, then its group. Watch out for the tricky ones.',
  words: 'classify classification vertebrate invertebrate mammal bird reptile amphibian fish insect arachnid spider crustacean mollusc worm annelid animal kingdom sort key',
  icon: '<circle cx="24" cy="8" r="4"/><circle cx="12" cy="24" r="4"/><circle cx="36" cy="24" r="4"/><circle cx="6" cy="40" r="3"/><circle cx="18" cy="40" r="3"/><circle cx="30" cy="40" r="3"/><circle cx="42" cy="40" r="3"/><path d="M22 11l-8 10M26 11l8 10M11 27l-4 10M13 27l4 10M35 27l-4 10M37 27l4 10"/>',
  tries: ['Sort 5 animals in a row correctly', 'Get a tricky one right (like the bat or the whale shark)', 'Sort 3 invertebrates correctly'],
  hints: ['Read all three clues before you choose. Fur or milk means mammal; feathers mean bird.', 'Tricky ones look like another group. Go by the clues, not the name or where it lives.', 'No backbone? Count the legs: 6 is an insect, 8 an arachnid. A soft body with a shell is a mollusc.'],
  about: 'Scientists sort animals by what their bodies share, not by where they live or what they look like at first glance. The first split here is the backbone: vertebrates have one, invertebrates don’t (about 97% of all animal species are invertebrates).\nThe five vertebrate groups are classes. The invertebrate groups shown are the ones students meet most often; there are many more (jellyfish, sea stars, sponges and others).\nA few animals break a group’s usual rule, like the platypus, a mammal that lays eggs. The clues that decide are the ones every member shares: hair and milk for mammals, feathers for birds.',
  mount({ stage, panel, api }) {
    const r = rng(Date.now() % 100000);
    let deck = shuffle(CRITTERS, r), i = 0, step = 'backbone', pickedSide = '', pickedGroup = '', streak = 0, inverts = 0, right = 0, tried = 0, result = null;
    const cur = () => deck[i % deck.length];
    const isVert = (g) => VERT.some((v) => v[0] === g);
    const cv = canvas(stage, (ctx, w, h) => {
      const c = cur(), narrow = w < 560;
      // the card: the animal and its clues
      ctx.font = `700 ${narrow ? 20 : 26}px -apple-system, Segoe UI, sans-serif`; text(ctx, c[0], w / 2, 40, INK, 'center');
      ctx.font = '600 13px -apple-system, Segoe UI, sans-serif';
      const clueY = 66, cw = Math.min(200, (w - 40) / 3);
      c[2].forEach((cl, k) => { const x = w / 2 + (k - 1) * (cw + 8); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.roundRect(x - cw / 2, clueY, cw, 30, 15); ctx.fill();
        // (the clue in two lines when it doesn't fit in one, smaller only if it must be)
        let fs = 13, lines = [cl];
        const fits = () => lines.every((ln) => ctx.measureText(ln).width <= cw - 14);
        ctx.font = `600 ${fs}px -apple-system, Segoe UI, sans-serif`;
        if (!fits()) { const ws = cl.split(' '), half = Math.ceil(ws.length / 2); lines = [ws.slice(0, half).join(' '), ws.slice(half).join(' ')]; }
        while (!fits() && fs > 9) { fs--; ctx.font = `600 ${fs}px -apple-system, Segoe UI, sans-serif`; }
        lines.forEach((ln, q) => text(ctx, ln, x, clueY + (lines.length === 1 ? 19 : 12 + q * (fs + 1)), INK, 'center')); });
      // the key: a branching chart; your path lights up
      const top = 128, rowY = [top, top + (h - top) * 0.33, top + (h - top) * 0.72];
      const box = (x, y, label, sub, state, bwIn) => {
        const bw = bwIn || (narrow ? Math.min(96, w / 3.4) : Math.min(120, w / 11)), keep = !!sub && !narrow && (y < rowY[2] || bw >= 118), bh = keep ? 40 : 28; // (the small line under a name only where it fits)
        if (!keep) sub = '';
        ctx.fillStyle = state === 'ok' ? 'rgba(127,224,168,.25)' : state === 'bad' ? 'rgba(255,122,122,.25)' : state === 'on' ? 'rgba(255,207,90,.2)' : 'rgba(255,255,255,.06)';
        ctx.strokeStyle = state === 'ok' ? C.green : state === 'bad' ? C.red : state === 'on' ? C.gold : FAINT; ctx.lineWidth = state ? 2 : 1;
        ctx.beginPath(); ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, 8); ctx.fill(); ctx.stroke();
        let fs = narrow ? 11 : 12; do { ctx.font = `600 ${fs}px -apple-system, Segoe UI, sans-serif`; } while (ctx.measureText(label).width > bw - 6 && --fs > 8); text(ctx, label, x, y + (sub ? -3 : 4), INK, 'center');
        if (sub) { ctx.font = '500 9px -apple-system, Segoe UI, sans-serif'; text(ctx, sub.length > 26 ? sub.slice(0, 25) + '…' : sub, x, y + 11, DIM, 'center'); }
      };
      const link = (x1, y1, x2, y2, lit) => { ctx.strokeStyle = lit ? C.gold : FAINT; ctx.lineWidth = lit ? 2 : 1; ctx.beginPath(); ctx.moveTo(x1, y1 + 14); ctx.lineTo(x2, y2 - 14); ctx.stroke(); };
      const ans = c[1], ansVert = isVert(ans);
      const sideState = (v) => (result ? (v === ansVert ? 'ok' : (pickedSide === (v ? 'v' : 'i') ? 'bad' : '')) : pickedSide === (v ? 'v' : 'i') ? 'on' : '');
      const vx = w * 0.27, ix = w * 0.73;
      box(w / 2, rowY[0], 'Animals', '', '');
      link(w / 2, rowY[0], vx, rowY[1], pickedSide === 'v'); link(w / 2, rowY[0], ix, rowY[1], pickedSide === 'i');
      box(vx, rowY[1], 'Vertebrates', 'have a backbone', sideState(true)); box(ix, rowY[1], 'Invertebrates', 'no backbone', sideState(false));
      // (a phone shows one side's groups at a time: the side picked, or the right side once answered)
      const showSide = narrow ? (result ? (ansVert ? 'v' : 'i') : pickedSide) : '';
      [[VERT, 0.02, 0.5, vx, 'v'], [INVERT, 0.5, 0.98, ix, 'i']].forEach(([list, a, b, px, side]) => {
        if (narrow && side !== showSide) return;
        if (narrow) { a = 0.01; b = 0.99; }
        list.forEach(([k, name, sub], j) => {
          const x = w * (a + ((b - a) * (j + 0.5)) / list.length), lit = pickedGroup === k;
          link(px, rowY[1], x, rowY[2], lit);
          box(x, rowY[2], name, sub, result ? (k === ans ? 'ok' : lit ? 'bad' : '') : lit ? 'on' : '', narrow ? (w * 0.98) / 5 - 4 : 0);
        });
      });
      text(ctx, `${right} right of ${tried}${streak > 1 ? ` · ${streak} in a row` : ''}`, w / 2, h - 10, DIM, 'center');
    });
    const g = group(panel, 'Step 1: does it have a backbone?');
    const r1 = row(g, 'lab-row-btns');
    const bV = button(r1, 'Vertebrate', () => side('v')), bI = button(r1, 'Invertebrate', () => side('i'));
    const g2 = group(panel, 'Step 2: which group?');
    const r2 = row(g2, 'lab-row-btns');
    const grpBtns = [...VERT, ...INVERT].map(([k, name]) => { const b = button(r2, name, () => choose(k)); b.dataset.g = k; return b; });
    const r3 = row(panel, 'lab-row-btns');
    const next = button(r3, 'Next animal', () => { i++; reset(); }, 'main');
    const info = note(panel);
    function reset() { step = 'backbone'; pickedSide = ''; pickedGroup = ''; result = null; info.textContent = 'Read the clues, then choose.'; paint(); }
    function side(s) { if (result) return; pickedSide = s; step = 'group'; paint(); }
    function choose(k) {
      if (result || !pickedSide) return;
      if ((pickedSide === 'v') !== isVert(k)) return;
      pickedGroup = k;
      const c = cur(), ok = k === c[1] && (pickedSide === 'v') === isVert(c[1]);
      result = ok ? 'ok' : 'bad'; tried++;
      if (ok) { right++; streak++; if (c[4]) api.check(1); if (!isVert(c[1])) { inverts++; if (inverts >= 3) api.check(2); } if (streak >= 5) api.check(0); } else streak = 0;
      const nm = [...VERT, ...INVERT].find((x) => x[0] === c[1])[1];
      info.innerHTML = `<strong style="color:${ok ? C.green : C.red}">${ok ? 'Right.' : `Not quite: it is in ${esc(nm)}.`}</strong> ${esc(c[3])}`;
      paint();
    }
    function paint() {
      bV.setAttribute('aria-pressed', String(pickedSide === 'v')); bI.setAttribute('aria-pressed', String(pickedSide === 'i'));
      grpBtns.forEach((b) => { const v = isVert(b.dataset.g); b.hidden = !pickedSide || (pickedSide === 'v') !== v; b.setAttribute('aria-pressed', String(pickedGroup === b.dataset.g)); });
      next.disabled = !result;
      cv.redraw();
    }
    reset();
    return {
      state: () => `sorting the ${cur()[0].toLowerCase()} (clues: ${cur()[2].join('; ').toLowerCase()}); ${result ? (result === 'ok' ? 'answered right' : `answered ${pickedGroup}, which is wrong`) : pickedSide ? `chose ${pickedSide === 'v' ? 'vertebrate' : 'invertebrate'}, choosing a group` : 'not answered yet'}; ${right} right of ${tried}`,
      destroy: () => cv.destroy(),
    };
  },
};

/* ======================= Animal life cycles ======================= */
// small drawings, centred on (x, y), about s across
const blobAt = (ctx, x, y, rx, ry, col, rot = 0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot, 0, Math.PI * 2); ctx.fill(); };
const stroke = (ctx, col, wdt, pts) => { ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
const DRAW = {
  spawn(ctx, x, y, s) { for (let k = 0; k < 14; k++) { const a = k * 2.4, d = Math.sqrt(k) * s * 0.11; blobAt(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, s * 0.09, s * 0.09, 'rgba(200,230,255,.55)'); dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, s * 0.035, '#1b1b1b'); } },
  tadpole(ctx, x, y, s, t) { const wv = Math.sin(t * 8) * s * 0.06; stroke(ctx, '#3c3a34', s * 0.06, [[x - s * 0.05, y], [x - s * 0.22, y + wv], [x - s * 0.4, y - wv]]); blobAt(ctx, x + s * 0.08, y, s * 0.16, s * 0.12, '#4a4840'); dot(ctx, x + s * 0.16, y - s * 0.04, s * 0.025, '#ddd'); },
  legs(ctx, x, y, s, t) { DRAW.tadpole(ctx, x, y, s, t); stroke(ctx, '#4a4840', s * 0.04, [[x - s * 0.02, y + s * 0.08], [x - s * 0.1, y + s * 0.18], [x - s * 0.02, y + s * 0.22]]); stroke(ctx, '#4a4840', s * 0.03, [[x + s * 0.12, y + s * 0.09], [x + s * 0.16, y + s * 0.17]]); },
  froglet(ctx, x, y, s) { stroke(ctx, '#5f8a42', s * 0.05, [[x - s * 0.12, y], [x - s * 0.26, y + s * 0.02]]); DRAW.frog(ctx, x + s * 0.04, y, s * 0.8); },
  frog(ctx, x, y, s) { stroke(ctx, '#5f9a4a', s * 0.07, [[x - s * 0.12, y + s * 0.05], [x - s * 0.3, y + s * 0.16], [x - s * 0.12, y + s * 0.2]]); stroke(ctx, '#5f9a4a', s * 0.05, [[x + s * 0.12, y + s * 0.08], [x + s * 0.16, y + s * 0.2]]); blobAt(ctx, x, y, s * 0.24, s * 0.15, '#6aa84f'); blobAt(ctx, x + s * 0.2, y - s * 0.05, s * 0.13, s * 0.1, '#6aa84f'); dot(ctx, x + s * 0.22, y - s * 0.14, s * 0.05, '#6aa84f'); dot(ctx, x + s * 0.23, y - s * 0.15, s * 0.025, '#111'); },
  leafEgg(ctx, x, y, s) { blobAt(ctx, x, y, s * 0.38, s * 0.16, '#3f7a3a', -0.3); stroke(ctx, '#2c5a29', s * 0.015, [[x - s * 0.34, y + s * 0.1], [x + s * 0.34, y - s * 0.1]]); [[-0.05, -0.01], [0.04, -0.04], [0.12, -0.06]].forEach(([a, b]) => blobAt(ctx, x + a * s, y + b * s, s * 0.035, s * 0.045, '#f3ecc8')); },
  larva(ctx, x, y, s, t) { const n = 8; for (let k = n - 1; k >= 0; k--) { const px = x - s * 0.32 + k * s * 0.085, py = y + Math.sin(t * 4 + k * 0.8) * s * 0.03; blobAt(ctx, px, py, s * 0.07, s * 0.07, k % 2 ? '#7cc24f' : '#6aae43'); if (k < n - 1) dot(ctx, px, py + s * 0.06, s * 0.015, '#2c3a20'); } dot(ctx, x + s * 0.3, y - s * 0.02, s * 0.02, '#111'); },
  pupa(ctx, x, y, s) { stroke(ctx, '#6b5a3a', s * 0.02, [[x, y - s * 0.38], [x, y - s * 0.28]]); ctx.fillStyle = '#8fb86a'; ctx.beginPath(); ctx.moveTo(x, y - s * 0.28); ctx.quadraticCurveTo(x + s * 0.16, y - s * 0.12, x + s * 0.08, y + s * 0.2); ctx.quadraticCurveTo(x, y + s * 0.3, x - s * 0.08, y + s * 0.2); ctx.quadraticCurveTo(x - s * 0.16, y - s * 0.12, x, y - s * 0.28); ctx.fill(); [-0.1, 0, 0.1].forEach((a) => stroke(ctx, 'rgba(0,0,0,.2)', s * 0.012, [[x - s * 0.09, y + a * s], [x + s * 0.09, y + a * s]])); },
  butterfly(ctx, x, y, s, t) { const f = 0.75 + 0.25 * Math.cos(t * 6); [[1, '#ff9a3a'], [-1, '#ff9a3a']].forEach(([d, col]) => { blobAt(ctx, x + d * s * 0.17 * f, y - s * 0.08, s * 0.17 * f, s * 0.15, col, d * 0.4); blobAt(ctx, x + d * s * 0.12 * f, y + s * 0.11, s * 0.1 * f, s * 0.1, '#e07a2a', -d * 0.4); dot(ctx, x + d * s * 0.2 * f, y - s * 0.1, s * 0.03, '#2a1a10'); }); blobAt(ctx, x, y, s * 0.03, s * 0.2, '#2a1a10'); stroke(ctx, '#2a1a10', s * 0.012, [[x, y - s * 0.18], [x - s * 0.08, y - s * 0.32]]); stroke(ctx, '#2a1a10', s * 0.012, [[x, y - s * 0.18], [x + s * 0.08, y - s * 0.32]]); },
  pod(ctx, x, y, s) { ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - s * 0.4, y, s * 0.8, s * 0.3); blobAt(ctx, x, y + s * 0.13, s * 0.1, s * 0.07, '#a07a4a', -0.5); for (let k = 0; k < 5; k++) blobAt(ctx, x - s * 0.06 + k * s * 0.03, y + s * 0.13 + (k % 2) * s * 0.02, s * 0.018, s * 0.03, '#f0e0b0', 0.4); stroke(ctx, '#7fbf5f', s * 0.02, [[x + s * 0.2, y], [x + s * 0.24, y - s * 0.14]]); },
  hopper(ctx, x, y, s, wings) { stroke(ctx, '#4f7a2a', s * 0.03, [[x - s * 0.05, y + s * 0.04], [x - s * 0.22, y - s * 0.1], [x - s * 0.32, y + s * 0.12]]); stroke(ctx, '#4f7a2a', s * 0.02, [[x + s * 0.1, y + s * 0.05], [x + s * 0.12, y + s * 0.14]]); blobAt(ctx, x - s * 0.08, y, s * 0.26, s * 0.07, '#7fb03a'); blobAt(ctx, x + s * 0.2, y - s * 0.02, s * 0.08, s * 0.07, '#7fb03a'); if (wings) blobAt(ctx, x - s * 0.12, y - s * 0.05, s * 0.24, s * 0.05, 'rgba(90,120,40,.9)', -0.08); dot(ctx, x + s * 0.23, y - s * 0.04, s * 0.02, '#111'); stroke(ctx, '#4f7a2a', s * 0.01, [[x + s * 0.24, y - s * 0.07], [x + s * 0.38, y - s * 0.25]]); },
  nymph(ctx, x, y, s) { DRAW.hopper(ctx, x, y, s * 0.7, false); },
  nymph2(ctx, x, y, s) { DRAW.hopper(ctx, x, y, s * 0.88, false); blobAt(ctx, x - s * 0.04, y - s * 0.04, s * 0.08, s * 0.025, 'rgba(90,120,40,.9)'); },
  adultHopper(ctx, x, y, s) { DRAW.hopper(ctx, x, y, s, true); },
};
// [stage name, drawing, what happens, about how long]
const CYCLES = {
  frog: { name: 'Frog', kind: 'Metamorphosis (amphibian)', stages: [
    ['Eggs (frogspawn)', 'spawn', 'A clump of eggs in jelly, laid in water. The jelly protects them.', '1 to 3 weeks'],
    ['Tadpole', 'tadpole', 'Hatches with gills and a tail, and lives in water eating plants.', '2 to 6 weeks'],
    ['Tadpole with legs', 'legs', 'Back legs grow first, then front legs. Lungs start to form.', '6 to 9 weeks'],
    ['Froglet', 'froglet', 'Gills and most of the tail are gone. It can breathe air and leave the water.', '9 to 12 weeks'],
    ['Adult frog', 'frog', 'Breathes with lungs and its skin, hunts insects on land, and returns to water to lay eggs.', 'about 12 to 16 weeks from the egg'],
  ] },
  butterfly: { name: 'Butterfly', kind: 'Complete metamorphosis: 4 stages', stages: [
    ['Egg', 'leafEgg', 'Laid on the one kind of plant the caterpillar will eat.', '3 to 7 days'],
    ['Larva (caterpillar)', 'larva', 'Eats and grows fast, shedding its skin several times as it grows.', '2 to 4 weeks'],
    ['Pupa (chrysalis)', 'pupa', 'Inside the case the body is broken down and rebuilt into a butterfly. It does not eat or move.', '1 to 2 weeks'],
    ['Adult butterfly', 'butterfly', 'Comes out with wings, drinks nectar, and lays eggs.', 'lives 2 to 4 weeks as an adult'],
  ] },
  grasshopper: { name: 'Grasshopper', kind: 'Incomplete metamorphosis: 3 stages, no pupa', stages: [
    ['Egg pod', 'pod', 'Eggs are laid in a pod in the soil and wait out the dry season.', 'weeks to months'],
    ['Nymph', 'nymph', 'Looks like a small adult with no wings. It eats the same food as the adult.', '1 to 2 weeks'],
    ['Older nymph', 'nymph2', 'Sheds its skin about 5 times. Wing buds grow a little with each moult.', '4 to 6 weeks'],
    ['Adult grasshopper', 'adultHopper', 'After the last moult it has full wings and can fly and lay eggs.', 'lives about 2 months as an adult'],
  ] },
};
export { CYCLES };
const lifeCycleLab = {
  id: 'life-cycles', name: 'Animal life cycles', subject: 'biology', levels: ['elem'],
  topic: 'animal life cycles: a frog’s metamorphosis, complete metamorphosis in a butterfly and incomplete metamorphosis in a grasshopper',
  blurb: 'Follow a frog, a butterfly and a grasshopper from egg to adult, one stage at a time.',
  words: 'life cycle metamorphosis complete incomplete egg larva caterpillar pupa chrysalis nymph tadpole froglet frog butterfly grasshopper insect amphibian moult',
  icon: '<circle cx="24" cy="24" r="15"/><path d="M36 14l3 0 0-3"/><circle cx="24" cy="9" r="3"/><circle cx="39" cy="24" r="3"/><circle cx="24" cy="39" r="3"/><circle cx="9" cy="24" r="3"/>',
  tries: ['Follow the frog from eggs to adult frog', 'Find the stage where a caterpillar turns into a butterfly', 'Find the insect that never has a pupa stage'],
  hints: ['Pick Frog and tap Next stage until you reach the adult frog.', 'Pick Butterfly and step through: the change happens inside a case.', 'Pick Grasshopper and look at its young: they already look like small adults.'],
  about: 'Metamorphosis is a big change in body shape as an animal grows up. In complete metamorphosis (butterflies, beetles, flies, mosquitoes) the young look nothing like the adult and there is a resting pupa stage. In incomplete metamorphosis (grasshoppers, cockroaches, dragonflies) the young are nymphs that look like small adults and grow by moulting.\nFrogs are amphibians: their young live in water with gills and change into air-breathing adults.\nThe times shown are typical; they change with the species, the temperature and the food.',
  mount({ stage, panel, api }) {
    let kind = 'frog', at = 0, t = 0, seen = new Set([0]);
    const run = clock((dt) => { t += dt; cv.redraw(); return true; });
    const cv = canvas(stage, (ctx, w, h) => {
      const L = CYCLES[kind], n = L.stages.length, narrow = w < 560;
      const cx = narrow ? w / 2 : w * 0.38, cy = narrow ? h * 0.46 : h * 0.5, R = narrow ? Math.min(w * 0.36, h * 0.3) : Math.min(w * 0.28, h * 0.38);
      // the ring of stages, with arrows round
      L.stages.forEach((sg, k) => {
        const a = -Math.PI / 2 + (k / n) * Math.PI * 2, a2 = -Math.PI / 2 + ((k + 1) / n) * Math.PI * 2;
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, cur = k === at;
        ctx.strokeStyle = FAINT; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, a + 0.32, a2 - 0.32); ctx.stroke();
        const ax = cx + Math.cos(a2 - 0.32) * R, ay = cy + Math.sin(a2 - 0.32) * R, ta = a2 - 0.32 + Math.PI / 2;
        ctx.fillStyle = FAINT; ctx.beginPath(); ctx.moveTo(ax + Math.cos(ta) * 7, ay + Math.sin(ta) * 7); ctx.lineTo(ax + Math.cos(ta + 2.5) * 7, ay + Math.sin(ta + 2.5) * 7); ctx.lineTo(ax + Math.cos(ta - 2.5) * 7, ay + Math.sin(ta - 2.5) * 7); ctx.fill();
        const r0 = (cur ? 40 : 30) * (narrow ? 0.72 : 1);
        ctx.fillStyle = cur ? 'rgba(255,207,90,.16)' : 'rgba(255,255,255,.06)'; ctx.strokeStyle = cur ? C.gold : FAINT; ctx.lineWidth = cur ? 2 : 1; ctx.beginPath(); ctx.arc(x, y, r0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        DRAW[sg[1]](ctx, x, y, r0 * 1.6, calm() ? 0 : t);
        text(ctx, sg[0], x, y + r0 + 15, cur ? INK : DIM, 'center');
      });
      // the stage now, drawn big
      const S = L.stages[at];
      if (narrow) { DRAW[S[1]](ctx, cx, cy, R * 0.8, calm() ? 0 : t); }
      else {
        const bx = w * 0.78, by = h * 0.42, bs = Math.min(w * 0.3, h * 0.5);
        ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.roundRect(bx - bs / 2 - 10, by - bs / 2 - 10, bs + 20, bs + 20, 16); ctx.fill();
        DRAW[S[1]](ctx, bx, by, bs * 0.9, calm() ? 0 : t);
        ctx.font = '700 16px -apple-system, Segoe UI, sans-serif'; text(ctx, S[0], bx, by + bs / 2 + 34, INK, 'center');
        ctx.font = '600 12px -apple-system, Segoe UI, sans-serif'; text(ctx, `Stage ${at + 1} of ${n}`, bx, by + bs / 2 + 54, DIM, 'center');
      }
      text(ctx, L.kind, cx, h - 12, C.gold, 'center');
    });
    seg(group(panel, 'Animal'), { options: Object.entries(CYCLES).map(([k, v]) => [k, v.name]), value: kind, onChange: (v) => { kind = v; at = 0; seen = new Set([0]); report(); } });
    const r1 = row(panel, 'lab-row-btns');
    button(r1, 'Previous stage', () => go(-1));
    button(r1, 'Next stage', () => go(1), 'main');
    const info = note(panel);
    const st = stats(panel);
    function go(d) { const n = CYCLES[kind].stages.length; at = (at + d + n) % n; seen.add(at); report(); }
    function report() {
      const L = CYCLES[kind], S = L.stages[at];
      info.innerHTML = `<strong>${esc(S[0])}.</strong> ${esc(S[2])}`;
      st.set([['Animal', L.name], ['Stage', `${at + 1} of ${L.stages.length}`], ['How long', S[3]]]);
      if (kind === 'frog' && seen.size === L.stages.length && at === L.stages.length - 1) api.check(0);
      if (kind === 'butterfly' && S[1] === 'pupa') api.check(1);
      if (kind === 'grasshopper' && /nymph/.test(S[1])) api.check(2);
      cv.redraw();
    }
    report();
    if (!calm()) run.start();
    return {
      state: () => `the ${CYCLES[kind].name.toLowerCase()} life cycle (${CYCLES[kind].kind.toLowerCase()}), at stage ${at + 1}: ${CYCLES[kind].stages[at][0].toLowerCase()}`,
      destroy: () => { run.stop(); cv.destroy(); },
    };
  },
};

/* ======================= Compare hearts ======================= */
// the blood's way round, as points on a 0..1 board; o2: how much oxygen the blood carries on each leg (0 poor, 1 rich, between: mixed)
const HEARTS = {
  fish: { name: 'Fish', chambers: 2, loops: 'Single: heart, gills, body, heart', mix: 'No mixing: the heart only ever holds oxygen-poor blood', press: 'Low: blood slows down in the gills before it reaches the body', organ: 'Gills',
    rooms: [['Atrium', 0.42, 0.6, 0], ['Ventricle', 0.58, 0.6, 0]],
    path: [[[0.42, 0.6], [0.58, 0.6], [0.8, 0.6], [0.8, 0.14], [0.5, 0.1]], [[0.5, 0.1], [0.2, 0.14], [0.2, 0.9], [0.5, 0.92]], [[0.5, 0.92], [0.42, 0.9], [0.42, 0.6]]], o2: [0, 1, 0] },
  frog: { name: 'Frog', chambers: 3, loops: 'Double: heart to lungs and skin, and heart to body', mix: 'Some mixing in the one ventricle', press: 'Medium', organ: 'Lungs and skin',
    rooms: [['Right atrium', 0.4, 0.44, 0], ['Left atrium', 0.6, 0.44, 1], ['Ventricle', 0.5, 0.6, 0.5]],
    path: [[[0.5, 0.6], [0.3, 0.6], [0.3, 0.14], [0.5, 0.1]], [[0.5, 0.1], [0.7, 0.14], [0.7, 0.44], [0.6, 0.44], [0.5, 0.6]], [[0.5, 0.6], [0.85, 0.6], [0.85, 0.9], [0.5, 0.92]], [[0.5, 0.92], [0.15, 0.9], [0.15, 0.44], [0.4, 0.44], [0.5, 0.6]]], o2: [0.5, 1, 0.5, 0] },
  reptile: { name: 'Reptile', chambers: 3, loops: 'Double', mix: 'A little: a part wall in the ventricle keeps most blood apart', press: 'Medium', organ: 'Lungs',
    rooms: [['Right atrium', 0.4, 0.44, 0], ['Left atrium', 0.6, 0.44, 1], ['Ventricle (part wall)', 0.5, 0.6, 0.5]],
    path: [[[0.44, 0.6], [0.3, 0.6], [0.3, 0.14], [0.5, 0.1]], [[0.5, 0.1], [0.7, 0.14], [0.7, 0.44], [0.6, 0.44], [0.56, 0.6]], [[0.56, 0.6], [0.85, 0.6], [0.85, 0.9], [0.5, 0.92]], [[0.5, 0.92], [0.15, 0.9], [0.15, 0.44], [0.4, 0.44], [0.44, 0.6]]], o2: [0.15, 1, 0.85, 0], wall: 0.6 },
  mammal: { name: 'Bird and mammal', chambers: 4, loops: 'Double: two pumps side by side', mix: 'None: the two sides are fully walled off', press: 'High: a strong left ventricle pushes blood hard round the body', organ: 'Lungs',
    rooms: [['Right atrium', 0.4, 0.44, 0], ['Left atrium', 0.6, 0.44, 1], ['Right ventricle', 0.4, 0.6, 0], ['Left ventricle', 0.6, 0.6, 1]],
    path: [[[0.4, 0.6], [0.3, 0.6], [0.3, 0.14], [0.5, 0.1]], [[0.5, 0.1], [0.7, 0.14], [0.7, 0.44], [0.6, 0.44], [0.6, 0.6]], [[0.6, 0.6], [0.85, 0.6], [0.85, 0.9], [0.5, 0.92]], [[0.5, 0.92], [0.15, 0.9], [0.15, 0.44], [0.4, 0.44], [0.4, 0.6]]], o2: [0, 1, 1, 0], wall: 1 },
};
export { HEARTS };
const o2col = (v) => `rgb(${Math.round(90 + 165 * v)},${Math.round(110 - 20 * v)},${Math.round(255 - 165 * v)})`; // (blue: poor, red: rich, purple between)
const heartsLab = {
  id: 'compare-hearts', name: 'Compare hearts', subject: 'biology', levels: ['hs', 'college'],
  topic: 'comparative circulation: 2-chambered fish heart and single circulation, 3-chambered amphibian and reptile hearts, 4-chambered bird and mammal hearts and double circulation',
  blurb: 'Fish, frog, reptile, bird and mammal: watch blood go round each heart and see where it mixes.',
  words: 'heart chambers atrium ventricle circulation single double circulatory system fish frog amphibian reptile bird mammal oxygen blood mixing comparative anatomy',
  icon: '<path d="M24 40C12 31 6 24 6 16a8 8 0 0 1 18-3 8 8 0 0 1 18 3c0 8-6 15-18 24z"/><path d="M24 13v20M14 22h20"/>',
  tries: ['See blood go round just once in a fish', 'Find where a frog’s blood mixes', 'Answer: which hearts are two separate pumps?'],
  hints: ['Pick Fish and follow one dot: heart, gills, body, back to the heart.', 'Pick Frog and look at the one ventricle: the purple blood is mixed.', 'Look for the heart with a full wall down the middle, then answer below.'],
  about: 'Blue is oxygen-poor blood, red is oxygen-rich, purple is a mix. The board is a diagram, not a picture of a real heart: lungs or gills at the top, the body at the bottom.\nA fish has single circulation: blood passes the heart once per trip and loses pressure in the gills. Animals with lungs have double circulation: one loop to the lungs, one to the body, so the body gets blood at full pressure.\nFrogs also take in oxygen through the skin, and a ridge in the frog’s heart (the spiral valve) keeps some of the blood apart. Crocodiles are reptiles with four chambers. Birds and mammals evolved four chambers separately.',
  mount({ stage, panel, api }) {
    let kind = 'fish', t = 0, answered = '';
    const run = clock((dt) => { t += dt; cv.redraw(); return true; });
    const cv = canvas(stage, (ctx, w, h) => {
      const H = HEARTS[kind], P = (p) => [w * 0.08 + p[0] * w * 0.84, 14 + p[1] * (h - 50)];
      // the organs: lungs or gills at the top, the body at the bottom
      // the vessels, coloured by the blood in them
      H.path.forEach((leg, k) => { ctx.strokeStyle = o2col(H.o2[k]); ctx.globalAlpha = 0.45; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.beginPath(); leg.forEach((p, j) => { const [x, y] = P(p); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.globalAlpha = 1; });
      // the blood, moving round
      const legs = H.path.map((leg) => { const pts = leg.map(P); let L = 0; const seg = pts.slice(1).map((p, j) => { const d = Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1]); L += d; return d; }); return { pts, seg, L }; });
      const total = legs.reduce((a, l) => a + l.L, 0), n = Math.round(total / 26), speed = calm() ? 0 : 60;
      for (let k = 0; k < n; k++) {
        let d = (k * (total / n) + t * speed) % total, li = 0;
        while (d > legs[li].L) { d -= legs[li].L; li++; }
        const l = legs[li]; let j = 0; while (d > l.seg[j] && j < l.seg.length - 1) { d -= l.seg[j]; j++; }
        const f = l.seg[j] ? d / l.seg[j] : 0, x = l.pts[j][0] + (l.pts[j + 1][0] - l.pts[j][0]) * f, y = l.pts[j][1] + (l.pts[j + 1][1] - l.pts[j][1]) * f;
        dot(ctx, x, y, 4.5, o2col(H.o2[li]));
      }
      // the heart's chambers
      const [hx, hy] = P([0.5, 0.52]);
      ctx.fillStyle = 'rgba(210,58,58,.12)'; ctx.strokeStyle = 'rgba(255,107,107,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(hx - w * 0.2, hy - (h - 50) * 0.16, w * 0.4, (h - 50) * 0.34, 20); ctx.fill(); ctx.stroke();
      H.rooms.forEach(([name, x, y, o]) => { const [px, py] = P([x, y]), bw = H.rooms.length === 3 && /Ventricle/.test(name) ? w * 0.26 : w * 0.13; ctx.fillStyle = o2col(o); ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.roundRect(px - bw / 2, py - 15, bw, 30, 10); ctx.fill(); ctx.globalAlpha = 1; let fs = 11; do { ctx.font = `600 ${fs}px -apple-system, Segoe UI, sans-serif`; } while (ctx.measureText(name).width > bw - 8 && --fs > 7); text(ctx, fs <= 7 ? name.replace(/^Right /, 'R. ').replace(/^Left /, 'L. ') : name, px, py + 4, '#fff', 'center'); });
      if (H.wall) { const [x1, y1] = P([0.5, 0.6 - 0.05]), [, y2] = P([0.5, 0.6 + 0.05]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1, y1 + (y2 - y1) * H.wall); ctx.stroke(); }
      [[0.5, 0.1, H.organ], [0.5, 0.92, 'Body']].forEach(([x, y, name]) => { const [px, py] = P([x, y]); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.strokeStyle = FAINT; ctx.beginPath(); ctx.roundRect(px - 70, py - 16, 140, 32, 12); ctx.fill(); ctx.stroke(); text(ctx, name, px, py + 4, INK, 'center'); });
      // the key
      [[0, 'Oxygen-poor'], [0.5, 'Mixed'], [1, 'Oxygen-rich']].forEach(([v, name], k) => { const x = 14 + k * 110; dot(ctx, x + 6, h - 14, 6, o2col(v)); text(ctx, name, x + 18, h - 10, DIM); });
    });
    seg(group(panel, 'Heart'), { options: Object.entries(HEARTS).map(([k, v]) => [k, v.name]), value: kind, onChange: (v) => { kind = v; report(); } });
    const st = stats(panel);
    const q = group(panel, 'Which hearts are two separate pumps, one for the lungs and one for the body?');
    const rq = row(q, 'lab-row-btns');
    const qa = Object.entries(HEARTS).map(([k, v]) => { const b = button(rq, v.name, () => answer(k)); b.dataset.k = k; return b; });
    const info = note(panel);
    function answer(k) {
      answered = k;
      qa.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
      if (k === 'mammal') { info.innerHTML = `<strong style="color:${C.green}">Right.</strong> Four chambers with a full wall: the right side pumps to the lungs, the left side to the body, and the two never mix.`; api.check(2); }
      else info.innerHTML = `<strong style="color:${C.red}">Not quite.</strong> ${k === 'fish' ? 'A fish heart is one pump: the blood goes to the gills and on to the body in one loop.' : 'Its ventricle is shared (fully or partly), so it is one pump for both loops.'} Look for a full wall down the middle.`;
    }
    function report() {
      const H = HEARTS[kind];
      st.set([['Chambers', String(H.chambers)], ['Circulation', H.loops], ['Mixing', H.mix], ['Pressure to the body', H.press]]);
      if (kind === 'fish') api.check(0);
      if (kind === 'frog') api.check(1);
      cv.redraw();
    }
    report();
    if (!calm()) run.start();
    return {
      state: () => `the ${HEARTS[kind].name.toLowerCase()} heart: ${HEARTS[kind].chambers} chambers, ${HEARTS[kind].loops.toLowerCase()} circulation; ${answered ? `answered ${HEARTS[answered].name}` : 'question not answered yet'}`,
      destroy: () => { run.stop(); cv.destroy(); },
    };
  },
};

export const ANIMAL_LABS = [animalBodyLab, classifyLab, lifeCycleLab, heartsLab];
