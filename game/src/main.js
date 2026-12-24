// Saltmarsh Atlas — The Tidebound Courier.
// A small original open world on one canvas: a tidal valley of market
// town, river, lake, pinewood and crags, crossed on foot, by cart along
// the causeways and by boat on open water. Five keepers, five parcels,
// twelve tide shells, and an atlas that fills in as you travel.
// Everything is procedural: terrain, buildings, people and sound.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW_W = canvas.width;
const VIEW_H = canvas.height;
const WORLD_W = 3200;
const WORLD_H = 2400;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => a + (b - a) * t;

// Deterministic scatter so the valley is the same on every visit.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rand = seeded(20261225);

// The five landmarks, west to east along the courier's route.
const LANDMARKS = [
  { id: 'gullmarket', name: 'Gullmarket', x: 520, y: 1500, kind: 'town',
    keeper: 'Postmistress Wren',
    greeting: 'Five parcels, five keepers, one tide. Mind the causeway carts — they are quicker than your boots.' },
  { id: 'tallow', name: 'Tallow Light', x: 430, y: 620, kind: 'lighthouse',
    keeper: 'Keeper Bram',
    greeting: 'The light burns tallow and patience. Your parcel smells of lamp oil — good, we were running low.' },
  { id: 'ninewheel', name: 'Ninewheel Mill', x: 1500, y: 980, kind: 'mill',
    keeper: 'Miller Odile',
    greeting: 'Nine wheels, and every one of them argues with the river. Leave the parcel by the flour sacks.' },
  { id: 'crag', name: 'Crag Observatory', x: 2620, y: 560, kind: 'observatory',
    keeper: 'Astronomer Pell',
    greeting: 'You climbed all that way with a brass astrolabe? Then the stars owe you a clear night.' },
  { id: 'shrine', name: 'Shrine of Low Water', x: 2380, y: 1780, kind: 'shrine',
    keeper: 'Tide-sister Maud',
    greeting: 'At low water the shrine rings itself. Set the parcel down gently; the marsh is listening.' },
];

// Parcels are delivered in route order; the atlas marks the next keeper.
const ROUTE = ['gullmarket', 'tallow', 'ninewheel', 'crag', 'shrine'];
const PARCEL_NAMES = [
  'a bundle of tide charts',
  'a tin of lamp oil',
  'a sack of millstone grit',
  'a brass astrolabe',
  'a jar of marsh honey',
];

// Water: a lake in the south-west and a river bending through the middle.
const LAKE = { x: 760, y: 1960, rx: 520, ry: 330 };
const RIVER = [
  [1500, 0], [1460, 420], [1560, 820], [1500, 1180],
  [1620, 1560], [1560, 1960], [1660, 2400],
];

// Causeways: cart roads joining the landmarks.
const ROADS = [
  [[520, 1500], [470, 1080], [430, 620]],
  [[520, 1500], [980, 1280], [1500, 980]],
  [[1500, 980], [2050, 760], [2620, 560]],
  [[1500, 980], [1960, 1400], [2380, 1780]],
  [[520, 1500], [1300, 1820], [2380, 1780]],
];

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function onRoad(x, y) {
  return ROADS.some((road) =>
    road.slice(1).some((p, i) => segmentDistance(x, y, road[i][0], road[i][1], p[0], p[1]) < 46));
}

function inWater(x, y) {
  const lake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 < 1;
  const river = RIVER.slice(1).some((p, i) =>
    segmentDistance(x, y, RIVER[i][0], RIVER[i][1], p[0], p[1]) < 58);
  return lake || river;
}

function inPinewood(x, y) {
  return x > 1750 && x < 3050 && y > 1050 && y < 2250 && !inWater(x, y);
}

function onCrags(x, y) {
  return y < 760 && x > 2050;
}

// Scenery scattered once at load: pines, crag rocks, reeds, houses, shells.
const pines = [];
while (pines.length < 260) {
  const x = 120 + rand() * (WORLD_W - 240);
  const y = 120 + rand() * (WORLD_H - 240);
  if (inWater(x, y) || onRoad(x, y)) continue;
  if (LANDMARKS.some((l) => Math.hypot(l.x - x, l.y - y) < 190)) continue;
  const density = inPinewood(x, y) ? 1 : 0.16;
  if (rand() > density) continue;
  pines.push({ x, y, s: 0.75 + rand() * 0.8, tone: rand() });
}

const rocks = [];
while (rocks.length < 90) {
  const x = 1950 + rand() * 1150;
  const y = 90 + rand() * 900;
  if (onRoad(x, y) || LANDMARKS.some((l) => Math.hypot(l.x - x, l.y - y) < 170)) continue;
  rocks.push({ x, y, s: 0.6 + rand() * 1.5, rot: rand() * Math.PI });
}

const reeds = [];
while (reeds.length < 140) {
  const angle = rand() * Math.PI * 2;
  const x = LAKE.x + Math.cos(angle) * LAKE.rx * (0.94 + rand() * 0.1);
  const y = LAKE.y + Math.sin(angle) * LAKE.ry * (0.94 + rand() * 0.1);
  reeds.push({ x, y, h: 14 + rand() * 22, sway: rand() * Math.PI * 2 });
}

// Twelve tide shells hidden around the valley for wanderers.
const SHELL_SPOTS = [
  [300, 2050], [1120, 2150], [820, 420], [1250, 640], [1900, 420],
  [2920, 900], [2860, 2050], [2050, 2150], [980, 1700], [1760, 1300],
  [640, 1120], [2500, 1320],
];
const shells = SHELL_SPOTS.map(([x, y]) => ({ x, y, taken: false }));

// Townsfolk who amble around Gullmarket and the mill.
const folk = [];
for (let i = 0; i < 14; i++) {
  const home = i < 9 ? LANDMARKS[0] : LANDMARKS[2];
  folk.push({
    home, x: home.x + (rand() - 0.5) * 320, y: home.y + (rand() - 0.5) * 240,
    tx: home.x, ty: home.y, wait: rand() * 3, hue: Math.floor(rand() * 360),
    lines: [
      'Mind the gulls, they steal ribbons.',
      'Tide turns at dusk, courier.',
      'The causeway cart is faster than walking.',
      'Twelve tide shells are scattered out there.',
      'Pell at the observatory owes me a star chart.',
    ],
  });
}

const player = { x: 520, y: 1580, vx: 0, vy: 0, face: 1, step: 0 };
const state = {
  mode: 'title', // title | play | atlas | done
  parcel: 0, // index into ROUTE of the next delivery
  shellsFound: 0,
  clock: 0.32, // fraction of the day; dawn is 0.25, dusk 0.75
  message: '',
  messageUntil: 0,
  startedAt: 0,
  finishedIn: 0,
};

const keys = new Set();
addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'enter' && state.mode === 'title') startRun();
  else if (key === 'm' && (state.mode === 'play' || state.mode === 'atlas')) {
    state.mode = state.mode === 'play' ? 'atlas' : 'play';
  } else if (key === 'e' && state.mode === 'play') interact();
  keys.add(key);
});
addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

function startRun() {
  state.mode = 'play';
  state.startedAt = performance.now();
  say('Postmistress Wren waits in Gullmarket. Press E to talk and deliver.');
}

function say(text, seconds = 6) {
  state.message = text;
  state.messageUntil = performance.now() + seconds * 1000;
}

// Tiny procedural chimes; no audio files.
let audio = null;
function chime(notes) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    notes.forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, audio.currentTime + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + i * 0.12 + 0.5);
      osc.connect(gain).connect(audio.destination);
      osc.start(audio.currentTime + i * 0.12);
      osc.stop(audio.currentTime + i * 0.12 + 0.55);
    });
  } catch { /* sound is decoration; silence is fine */ }
}

function nextKeeper() {
  if (state.parcel >= ROUTE.length) return null;
  return LANDMARKS.find((l) => l.id === ROUTE[state.parcel]);
}

function interact() {
  const keeper = nextKeeper();
  if (keeper && dist(player, keeper) < 120) {
    const parcelName = PARCEL_NAMES[state.parcel];
    state.parcel += 1;
    chime([523, 659, 784]);
    if (state.parcel >= ROUTE.length) {
      state.mode = 'done';
      state.finishedIn = Math.round((performance.now() - state.startedAt) / 1000);
      chime([523, 659, 784, 1047]);
    } else {
      const next = nextKeeper();
      say(`${keeper.keeper}: "${keeper.greeting}" Delivered ${parcelName}. Next: ${next.name}, ${next.keeper}.`, 9);
    }
    return;
  }
  const near = folk.find((f) => dist(player, f) < 70);
  if (near) {
    say(`"${near.lines[Math.floor(Math.random() * near.lines.length)]}"`, 4);
    return;
  }
  const place = LANDMARKS.find((l) => dist(player, l) < 150);
  if (place) say(`${place.name} — ${place.keeper}.`, 4);
}

function travelMode(x, y) {
  if (inWater(x, y)) return { name: 'boat', speed: 300 };
  if (onRoad(x, y)) return { name: 'cart', speed: 340 };
  if (onCrags(x, y)) return { name: 'scramble', speed: 150 };
  return { name: 'foot', speed: 215 };
}

function update(dt) {
  state.clock = (state.clock + dt / 240) % 1; // a full day in four minutes
  if (state.mode !== 'play') return;

  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const moving = dx !== 0 || dy !== 0;
  const mode = travelMode(player.x, player.y);
  const hurry = keys.has('shift') ? 1.45 : 1;
  if (moving) {
    const len = Math.hypot(dx, dy);
    player.x = clamp(player.x + (dx / len) * mode.speed * hurry * dt, 40, WORLD_W - 40);
    player.y = clamp(player.y + (dy / len) * mode.speed * hurry * dt, 40, WORLD_H - 40);
    if (dx !== 0) player.face = Math.sign(dx);
    player.step += dt * (mode.name === 'boat' ? 2 : 9);
  }

  for (const shell of shells) {
    if (!shell.taken && dist(player, shell) < 44) {
      shell.taken = true;
      state.shellsFound += 1;
      chime([880, 1175]);
      say(`A tide shell! ${state.shellsFound} of ${shells.length} found.`, 4);
    }
  }

  for (const person of folk) {
    if (dist(person, person) === 0 && person.wait > 0) person.wait -= dt;
    const d = Math.hypot(person.tx - person.x, person.ty - person.y);
    if (d < 8) {
      if (person.wait <= 0) {
        person.tx = person.home.x + (Math.random() - 0.5) * 380;
        person.ty = person.home.y + (Math.random() - 0.5) * 280;
        person.wait = 1 + Math.random() * 3;
      }
    } else {
      person.x += ((person.tx - person.x) / d) * 42 * dt;
      person.y += ((person.ty - person.y) / d) * 42 * dt;
    }
  }
}

// Daylight tint: warm at dawn and dusk, deep blue at night.
function daylight() {
  const c = state.clock;
  const sun = Math.sin((c - 0.25) / 0.5 * Math.PI); // 1 at noon, -1 at midnight
  return clamp(0.22 + 0.78 * Math.max(0, sun), 0.22, 1);
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * factor);
  const g = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
  return `rgb(${r},${g},${b})`;
}

function camera() {
  return {
    x: clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
}

function drawTerrain(cam, light) {
  ctx.fillStyle = shade('#79a86b', light);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Marsh and meadow patches.
  ctx.fillStyle = shade('#8fb877', light);
  for (let i = 0; i < 26; i++) {
    const x = ((i * 613) % WORLD_W) - cam.x;
    const y = ((i * 389) % WORLD_H) - cam.y;
    if (x < -320 || y < -220 || x > VIEW_W + 320 || y > VIEW_H + 220) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, 240, 130, i, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crag country in the north-east.
  ctx.fillStyle = shade('#9a958c', light);
  ctx.beginPath();
  ctx.moveTo(2050 - cam.x, 0 - cam.y);
  ctx.lineTo(WORLD_W - cam.x, 0 - cam.y);
  ctx.lineTo(WORLD_W - cam.x, 760 - cam.y);
  ctx.lineTo(2380 - cam.x, 620 - cam.y);
  ctx.lineTo(2050 - cam.x, 760 - cam.y);
  ctx.closePath();
  ctx.fill();

  // Lake and river.
  ctx.fillStyle = shade('#4d8fa8', light);
  ctx.beginPath();
  ctx.ellipse(LAKE.x - cam.x, LAKE.y - cam.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade('#4d8fa8', light);
  ctx.lineWidth = 116;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  RIVER.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x - cam.x, y - cam.y);
    else ctx.lineTo(x - cam.x, y - cam.y);
  });
  ctx.stroke();
  ctx.strokeStyle = shade('#6fb3c9', light);
  ctx.lineWidth = 70;
  ctx.stroke();

  // Causeway roads with pale edges.
  for (const road of ROADS) {
    for (const [width, color] of [[92, '#b7a37e'], [76, '#cbb98f']]) {
      ctx.strokeStyle = shade(color, light);
      ctx.lineWidth = width;
      ctx.beginPath();
      road.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x - cam.x, y - cam.y);
        else ctx.lineTo(x - cam.x, y - cam.y);
      });
      ctx.stroke();
    }
  }
}

function drawPine(pine, cam, light) {
  const x = pine.x - cam.x, y = pine.y - cam.y;
  if (x < -60 || y < -90 || x > VIEW_W + 60 || y > VIEW_H + 60) return;
  const s = pine.s;
  ctx.fillStyle = shade('#5d4630', light);
  ctx.fillRect(x - 3 * s, y - 8 * s, 6 * s, 14 * s);
  const greens = ['#2f6b46', '#35754c', '#2a5f3e'];
  ctx.fillStyle = shade(greens[Math.floor(pine.tone * 3)], light);
  for (let tier = 0; tier < 3; tier++) {
    const w = (30 - tier * 7) * s;
    const top = y - (18 + tier * 16) * s;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top + 22 * s);
    ctx.lineTo(x, top);
    ctx.lineTo(x + w / 2, top + 22 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRock(rock, cam, light) {
  const x = rock.x - cam.x, y = rock.y - cam.y;
  if (x < -80 || y < -80 || x > VIEW_W + 80 || y > VIEW_H + 80) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rock.rot);
  ctx.fillStyle = shade('#7d786f', light);
  ctx.beginPath();
  ctx.ellipse(0, 0, 26 * rock.s, 17 * rock.s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade('#948f85', light);
  ctx.beginPath();
  ctx.ellipse(-6 * rock.s, -5 * rock.s, 15 * rock.s, 9 * rock.s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBuilding(landmark, cam, light, now) {
  const x = landmark.x - cam.x, y = landmark.y - cam.y;
  if (x < -260 || y < -300 || x > VIEW_W + 260 || y > VIEW_H + 260) return;
  ctx.save();
  ctx.translate(x, y);

  if (landmark.kind === 'town') {
    const houses = [[-110, -40], [-30, -80], [60, -50], [-80, 40], [30, 30], [110, 50]];
    for (const [hx, hy] of houses) {
      ctx.fillStyle = shade('#e8dcc4', light);
      ctx.fillRect(hx - 34, hy - 26, 68, 52);
      ctx.fillStyle = shade('#a8543f', light);
      ctx.beginPath();
      ctx.moveTo(hx - 42, hy - 26);
      ctx.lineTo(hx, hy - 62);
      ctx.lineTo(hx + 42, hy - 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = shade('#ffd98a', Math.max(light, 0.55));
      ctx.fillRect(hx - 8, hy - 8, 16, 20);
    }
    // Market stalls with striped awnings.
    for (const [sx, sy] of [[-140, 90], [-40, 110], [70, 100]]) {
      ctx.fillStyle = shade('#8a6844', light);
      ctx.fillRect(sx - 30, sy, 60, 26);
      for (let stripe = 0; stripe < 6; stripe++) {
        ctx.fillStyle = shade(stripe % 2 ? '#c94f43' : '#f2e7d0', light);
        ctx.fillRect(sx - 36 + stripe * 12, sy - 22, 12, 22);
      }
    }
  } else if (landmark.kind === 'lighthouse') {
    for (let band = 0; band < 5; band++) {
      ctx.fillStyle = shade(band % 2 ? '#c94f43' : '#f4efe2', light);
      const w = 58 - band * 5;
      ctx.fillRect(-w / 2, -band * 34 - 34, w, 34);
    }
    ctx.fillStyle = shade('#3c4a55', light);
    ctx.fillRect(-20, -196, 40, 28);
    const glow = 0.55 + 0.45 * Math.sin(now / 700);
    ctx.fillStyle = `rgba(255, 214, 120, ${0.75 * glow})`;
    ctx.beginPath();
    ctx.arc(0, -182, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 214, 120, ${0.16 * glow})`;
    ctx.beginPath();
    ctx.moveTo(0, -182);
    ctx.lineTo(320, -250);
    ctx.lineTo(320, -110);
    ctx.closePath();
    ctx.fill();
  } else if (landmark.kind === 'mill') {
    ctx.fillStyle = shade('#e2d3b4', light);
    ctx.fillRect(-52, -96, 104, 110);
    ctx.fillStyle = shade('#7c5a3a', light);
    ctx.beginPath();
    ctx.moveTo(-64, -96);
    ctx.lineTo(0, -142);
    ctx.lineTo(64, -96);
    ctx.closePath();
    ctx.fill();
    // The great wheel, turning with the river.
    ctx.save();
    ctx.translate(66, -18);
    ctx.rotate(now / 1600);
    ctx.strokeStyle = shade('#6e5136', light);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    for (let spoke = 0; spoke < 8; spoke++) {
      const a = (spoke / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.stroke();
    }
    ctx.restore();
  } else if (landmark.kind === 'observatory') {
    ctx.fillStyle = shade('#cfd6da', light);
    ctx.fillRect(-58, -70, 116, 84);
    ctx.fillStyle = shade('#5b7d8f', light);
    ctx.beginPath();
    ctx.arc(0, -70, 58, Math.PI, 0);
    ctx.fill();
    ctx.save();
    ctx.translate(18, -112);
    ctx.rotate(-0.6);
    ctx.fillStyle = shade('#c9a24d', light);
    ctx.fillRect(0, -9, 96, 18);
    ctx.fillStyle = shade('#8a6d2f', light);
    ctx.fillRect(84, -12, 16, 24);
    ctx.restore();
  } else if (landmark.kind === 'shrine') {
    ctx.strokeStyle = shade('#e8e2d2', light);
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-52, 30);
    ctx.lineTo(-52, -78);
    ctx.moveTo(52, 30);
    ctx.lineTo(52, -78);
    ctx.moveTo(-70, -78);
    ctx.lineTo(70, -78);
    ctx.stroke();
    ctx.fillStyle = shade('#c9a24d', light);
    ctx.beginPath();
    ctx.arc(0, -44, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade('#7fb3a3', light);
    ctx.beginPath();
    ctx.ellipse(0, 42, 92, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPerson(x, y, hue, bob, isPlayer) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `hsl(${hue}, 55%, ${isPlayer ? 42 : 50}%)`;
  ctx.beginPath();
  ctx.ellipse(x, y, 11, 15 + bob, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(x, y - 19 + bob, 8, 0, Math.PI * 2);
  ctx.fill();
  if (isPlayer) {
    ctx.fillStyle = '#c94f43';
    ctx.fillRect(x - 10, y - 28 + bob, 20, 6);
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(x + 8, y - 6 + bob, 12, 14); // the parcel satchel
  }
}

function drawWorld(now) {
  const cam = camera();
  const light = daylight();
  drawTerrain(cam, light);

  for (const reed of reeds) {
    const x = reed.x - cam.x, y = reed.y - cam.y;
    if (x < -30 || y < -50 || x > VIEW_W + 30 || y > VIEW_H + 30) continue;
    const sway = Math.sin(now / 900 + reed.sway) * 3;
    ctx.strokeStyle = shade('#4e7d4a', light);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway, y - reed.h * 0.6, x + sway * 1.6, y - reed.h);
    ctx.stroke();
  }

  for (const shell of shells) {
    if (shell.taken) continue;
    const x = shell.x - cam.x, y = shell.y - cam.y;
    if (x < -30 || y < -30 || x > VIEW_W + 30 || y > VIEW_H + 30) continue;
    const pulse = 1 + 0.18 * Math.sin(now / 380 + shell.x);
    ctx.fillStyle = shade('#f6d8c3', Math.max(light, 0.6));
    ctx.beginPath();
    ctx.arc(x, y, 9 * pulse, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = shade('#d99a76', light);
    ctx.lineWidth = 2;
    for (const a of [-0.7, -0.35, 0, 0.35, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(a) * 9 * pulse, y - Math.cos(a) * 9 * pulse);
      ctx.stroke();
    }
  }

  const drawables = [
    ...rocks.map((r) => ({ y: r.y, draw: () => drawRock(r, cam, light) })),
    ...LANDMARKS.map((l) => ({ y: l.y + 30, draw: () => drawBuilding(l, cam, light, now) })),
    ...pines.map((p) => ({ y: p.y, draw: () => drawPine(p, cam, light) })),
    ...folk.map((f) => ({
      y: f.y,
      draw: () => drawPerson(f.x - cam.x, f.y - cam.y, f.hue, Math.sin(now / 300 + f.x) * 1.2, false),
    })),
    {
      y: player.y,
      draw: () => {
        const mode = travelMode(player.x, player.y);
        const px = player.x - cam.x, py = player.y - cam.y;
        if (mode.name === 'boat') {
          ctx.fillStyle = shade('#8a6844', light);
          ctx.beginPath();
          ctx.ellipse(px, py + 10, 30, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = shade('#f2e7d0', light);
          ctx.beginPath();
          ctx.moveTo(px, py - 44);
          ctx.lineTo(px, py + 4);
          ctx.lineTo(px + 22 * player.face, py + 4);
          ctx.closePath();
          ctx.fill();
        } else if (mode.name === 'cart') {
          ctx.fillStyle = shade('#7c5a3a', light);
          ctx.fillRect(px - 26, py + 2, 52, 16);
          ctx.fillStyle = shade('#4c3a26', light);
          for (const wx of [-17, 17]) {
            ctx.beginPath();
            ctx.arc(px + wx, py + 22, 9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        drawPerson(px, py - (mode.name === 'foot' ? Math.abs(Math.sin(player.step)) * 3 : 6), 200, 0, true);
      },
    },
  ];
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.draw());

  // Landmark nameplates and the next keeper's beacon.
  ctx.textAlign = 'center';
  for (const landmark of LANDMARKS) {
    const x = landmark.x - cam.x, y = landmark.y - cam.y;
    if (x < -160 || y < -220 || x > VIEW_W + 160 || y > VIEW_H + 160) continue;
    ctx.font = '600 19px Georgia, serif';
    ctx.fillStyle = 'rgba(16,32,43,0.55)';
    const w = ctx.measureText(landmark.name).width + 22;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 168, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#f4efe2';
    ctx.fillText(landmark.name, x, y - 147);
  }
  const keeper = nextKeeper();
  if (keeper && state.mode === 'play') {
    const x = keeper.x - cam.x, y = keeper.y - cam.y;
    const bob = Math.sin(now / 320) * 7;
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(x, y - 196 + bob);
    ctx.lineTo(x - 13, y - 222 + bob);
    ctx.lineTo(x + 13, y - 222 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Night falls as a translucent blue wash.
  if (light < 0.98) {
    ctx.fillStyle = `rgba(18, 30, 66, ${(1 - light) * 0.42})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(16,32,43,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,239,226,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawMinimap() {
  const w = 232, h = 174, x = VIEW_W - w - 18, y = 18;
  const sx = w / WORLD_W, sy = h / WORLD_H;
  panel(x - 8, y - 8, w + 16, h + 16);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();
  ctx.fillStyle = '#79a86b';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#4d8fa8';
  ctx.beginPath();
  ctx.ellipse(x + LAKE.x * sx, y + LAKE.y * sy, LAKE.rx * sx, LAKE.ry * sy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4d8fa8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  RIVER.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(x + px * sx, y + py * sy);
    else ctx.lineTo(x + px * sx, y + py * sy);
  });
  ctx.stroke();
  ctx.strokeStyle = '#cbb98f';
  ctx.lineWidth = 3;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(x + px * sx, y + py * sy);
      else ctx.lineTo(x + px * sx, y + py * sy);
    });
    ctx.stroke();
  }
  for (const landmark of LANDMARKS) {
    ctx.fillStyle = '#f4efe2';
    ctx.beginPath();
    ctx.arc(x + landmark.x * sx, y + landmark.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const keeper = nextKeeper();
  if (keeper) {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(x + keeper.x * sx, y + keeper.y * sy, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c94f43';
  ctx.beginPath();
  ctx.arc(x + player.x * sx, y + player.y * sy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(now) {
  const keeper = nextKeeper();
  panel(18, 18, 430, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4efe2';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('Saltmarsh Atlas', 38, 50);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#cfe3d8';
  if (keeper) {
    ctx.fillText(`Parcel ${state.parcel + 1} of ${ROUTE.length}: ${PARCEL_NAMES[state.parcel]}`, 38, 76);
    ctx.fillText(`Deliver to ${keeper.keeper} at ${keeper.name}`, 38, 98);
  } else {
    ctx.fillText('All five parcels delivered.', 38, 76);
  }

  panel(18, VIEW_H - 62, 330, 44);
  ctx.fillStyle = '#f4efe2';
  ctx.font = '16px Georgia, serif';
  const mode = travelMode(player.x, player.y).name;
  const modeLabel = { foot: 'on foot', cart: 'by cart', boat: 'by boat', scramble: 'scrambling' }[mode];
  ctx.fillText(`Tide shells ${state.shellsFound}/${shells.length}   ·   travelling ${modeLabel}`, 38, VIEW_H - 34);

  if (state.message && now < state.messageUntil) {
    ctx.font = '17px Georgia, serif';
    const lines = wrapText(state.message, 760);
    const h = lines.length * 24 + 26;
    panel((VIEW_W - 820) / 2, VIEW_H - h - 76, 820, h);
    ctx.fillStyle = '#f4efe2';
    ctx.textAlign = 'center';
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, VIEW_H - h - 40 + i * 24));
    ctx.textAlign = 'left';
  }
}

function wrapText(text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawAtlas() {
  ctx.fillStyle = 'rgba(10,22,30,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 960, h = 720;
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  const sx = w / WORLD_W, sy = h / WORLD_H;
  ctx.fillStyle = '#e9dfc6';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.clip();
  ctx.fillStyle = '#9dbb84';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#b7b0a2';
  ctx.beginPath();
  ctx.moveTo(x + 2050 * sx, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + 760 * sy);
  ctx.lineTo(x + 2380 * sx, y + 620 * sy);
  ctx.lineTo(x + 2050 * sx, y + 760 * sy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6fa8bd';
  ctx.beginPath();
  ctx.ellipse(x + LAKE.x * sx, y + LAKE.y * sy, LAKE.rx * sx, LAKE.ry * sy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6fa8bd';
  ctx.lineWidth = 26;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  RIVER.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(x + px * sx, y + py * sy);
    else ctx.lineTo(x + px * sx, y + py * sy);
  });
  ctx.stroke();
  ctx.strokeStyle = '#c9b183';
  ctx.lineWidth = 9;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(x + px * sx, y + py * sy);
      else ctx.lineTo(x + px * sx, y + py * sy);
    });
    ctx.stroke();
  }
  // The courier's route, dashed in red.
  ctx.strokeStyle = '#b4433a';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ROUTE.forEach((id, i) => {
    const l = LANDMARKS.find((m) => m.id === id);
    if (i === 0) ctx.moveTo(x + l.x * sx, y + l.y * sy);
    else ctx.lineTo(x + l.x * sx, y + l.y * sy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  for (const landmark of LANDMARKS) {
    const lx = x + landmark.x * sx, ly = y + landmark.y * sy;
    const delivered = ROUTE.indexOf(landmark.id) < state.parcel;
    ctx.fillStyle = delivered ? '#4e7d4a' : '#b4433a';
    ctx.beginPath();
    ctx.arc(lx, ly, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 20px Georgia, serif';
    ctx.fillStyle = '#2c3a33';
    ctx.fillText(landmark.name, lx, ly - 18);
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = '#57655c';
    ctx.fillText(landmark.keeper, lx, ly + 30);
  }
  ctx.fillStyle = '#1d4e79';
  ctx.beginPath();
  ctx.arc(x + player.x * sx, y + player.y * sy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4efe2';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4efe2';
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText('The Saltmarsh Atlas', VIEW_W / 2, y - 24);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#cfe3d8';
  ctx.fillText('Press M to fold the atlas away', VIEW_W / 2, y + h + 34);
}

function drawTitle(now) {
  drawWorld(now);
  ctx.fillStyle = 'rgba(10,22,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4efe2';
  ctx.font = '700 76px Georgia, serif';
  ctx.fillText('Saltmarsh Atlas', VIEW_W / 2, 300);
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('The Tidebound Courier', VIEW_W / 2, 352);
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = '#e6efe8';
  const blurb = [
    'Five parcels. Five keepers. One tidal valley.',
    'Walk the marsh, ride the causeway carts, sail the lake and river,',
    'and gather the twelve tide shells scattered along the way.',
  ];
  blurb.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 420 + i * 32));
  const pulse = 0.65 + 0.35 * Math.sin(now / 420);
  ctx.fillStyle = `rgba(244,239,226,${pulse})`;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText('Press Enter to begin the route', VIEW_W / 2, 580);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#cfe3d8';
  ctx.fillText('WASD / arrows move · Shift hurry · E talk & deliver · M atlas', VIEW_W / 2, 624);
}

function drawDone(now) {
  drawWorld(now);
  ctx.fillStyle = 'rgba(10,22,30,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText('The route is complete', VIEW_W / 2, 320);
  ctx.font = '22px Georgia, serif';
  ctx.fillStyle = '#f4efe2';
  const minutes = Math.floor(state.finishedIn / 60);
  const seconds = state.finishedIn % 60;
  ctx.fillText(`All five parcels delivered in ${minutes}m ${seconds}s.`, VIEW_W / 2, 386);
  ctx.fillText(`Tide shells gathered: ${state.shellsFound} of ${shells.length}.`, VIEW_W / 2, 426);
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillStyle = '#cfe3d8';
  ctx.fillText('At low water, the shrine rings itself — and today it rings for you.', VIEW_W / 2, 486);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  if (state.mode === 'title') drawTitle(now);
  else if (state.mode === 'atlas') { drawWorld(now); drawAtlas(); }
  else if (state.mode === 'done') drawDone(now);
  else { drawWorld(now); drawHud(now); drawMinimap(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
