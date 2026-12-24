// Saltmarsh Atlas — The Tidebound Courier.
// An original open-world game in one canvas: a 3200x2400 hand-laid valley
// (market town, river, lake, pinewood, crags, five landmarks) crossed on
// foot, by cart on the causeways and by boat on the water. The courier's
// route is the story: four parcels, four keepers, twelve tide shells,
// one atlas that fills in as you walk. Everything is procedural — terrain,
// buildings, people and sound — so the game plays offline from its files.

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = cv.width, H = cv.height;
const WORLD = { w: 3200, h: 2400 };
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Deterministic hash so the valley is the same on every visit.
function hash(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// ---- Geography -----------------------------------------------------------
const LAKE = { x: 2350, y: 1650, rx: 620, ry: 430 };
function riverX(y) { return 1500 + Math.sin(y / 420) * 260 + Math.sin(y / 137) * 60; }
function isWater(x, y) {
  const lake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 < 1;
  const river = Math.abs(x - riverX(y)) < 74 && y > 120;
  const sea = y > 2240;
  return lake || river || sea;
}
function isSand(x, y) {
  if (isWater(x, y)) return false;
  return isWater(x + 46, y) || isWater(x - 46, y) || isWater(x, y + 46) || isWater(x, y - 46);
}
const LANDMARKS = [
  { id: 'market', name: 'Gullmarket', x: 620, y: 1500, kind: 'market', keeper: 'Postmistress Wren',
    line: 'Four parcels, one tide. The atlas is yours now, courier — walk it true.' },
  { id: 'lighthouse', name: 'Tallow Light', x: 2860, y: 2080, kind: 'lighthouse', keeper: 'Keeper Bram',
    line: 'Lamp oil and letters. You crossed the whole marsh for this? Sit. Tea first.' },
  { id: 'mill', name: 'Ninewheel Mill', x: 1180, y: 760, kind: 'mill', keeper: 'Miller Odile',
    line: 'The wheel turns whether the river listens or not. Your parcel smells of salt — good.' },
  { id: 'observatory', name: 'Crag Observatory', x: 520, y: 420, kind: 'observatory', keeper: 'Astronomer Pell',
    line: 'From here the valley is a map that breathes. I charted your route in the margin.' },
  { id: 'shrine', name: 'Shrine of Low Water', x: 2050, y: 620, kind: 'shrine', keeper: 'Sister Marn',
    line: 'Leave a shell, take a blessing. The tide keeps what the road cannot.' },
];
// Causeways: polylines the cart can hurry along.
const ROADS = [
  [{ x: 620, y: 1500 }, { x: 1000, y: 1280 }, { x: 1180, y: 760 }, { x: 900, y: 520 }, { x: 520, y: 420 }],
  [{ x: 620, y: 1500 }, { x: 1250, y: 1620 }, { x: 1750, y: 1500 }, { x: 2300, y: 1180 }, { x: 2050, y: 620 }],
  [{ x: 1750, y: 1500 }, { x: 2250, y: 1900 }, { x: 2620, y: 2020 }, { x: 2860, y: 2080 }],
  [{ x: 1180, y: 760 }, { x: 1600, y: 700 }, { x: 2050, y: 620 }],
];
function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
function onRoad(p) {
  for (const road of ROADS) for (let i = 0; i + 1 < road.length; i++)
    if (segDist(p, road[i], road[i + 1]) < 42) return true;
  return false;
}
function isCrag(x, y) { return x < 980 && y < 700 && hash(Math.floor(x / 90), Math.floor(y / 90)) > 0.35; }
function isForest(x, y) {
  const pine = x > 1750 && x < 3050 && y > 180 && y < 980;
  const grove = x > 250 && x < 1050 && y > 1750 && y < 2200;
  return (pine || grove) && hash(Math.floor(x / 70), Math.floor(y / 70)) > 0.42;
}

// ---- State ---------------------------------------------------------------
const ROUTE = ['lighthouse', 'mill', 'observatory', 'shrine', 'market'];
const player = { x: 620, y: 1580, dir: 1, moving: false, phase: 0 };
let started = !!shot, finished = false, showMap = shot === 'map';
let stage = 0, shells = 0, clock = 0.32, message = '', messageUntil = 0;
let dialogue = null;
const shellSpots = [];
for (let i = 0; shellSpots.length < 12 && i < 400; i++) {
  const x = 200 + hash(i, 7) * 2800, y = 200 + hash(i, 13) * 2000;
  if (isSand(x, y) || (isWater(x, y) && hash(i, 3) > 0.5)) shellSpots.push({ x, y, taken: false });
}
if (shot === 'lake') { player.x = 2250; player.y = 1650; stage = 1; shells = 4; }
if (shot === 'quest') { player.x = 2790; player.y = 2010; dialogue = LANDMARKS[1]; }
if (shot === 'map') { player.x = 1500; player.y = 1250; stage = 2; shells = 7; }
if (shot === 'town') { clock = 0.78; }

const keys = {};
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === 'Enter') started = true;
  if (e.key.toLowerCase() === 'm') showMap = !showMap;
  if (e.key.toLowerCase() === 'e') interact();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener('click', () => { started = true; });

let audio = null;
function chime(freq) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.5);
  } catch { /* sound is a garnish, never a gate */ }
}
function say(text) { message = text; messageUntil = performance.now() + 4200; }
function target() { return LANDMARKS.find(l => l.id === ROUTE[stage]); }

function interact() {
  if (!started || finished) return;
  const near = LANDMARKS.find(l => dist(player, l) < 150);
  if (!near) { say('No one to talk to here — the road hums on.'); return; }
  dialogue = near;
  if (near.id === ROUTE[stage]) {
    stage++;
    chime(660 + stage * 60);
    if (stage >= ROUTE.length) { finished = true; }
    else say(`Parcel delivered to ${near.name}. Next: ${target().name}.`);
  } else chime(440);
}

// ---- Update --------------------------------------------------------------
let last = performance.now();
function update(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  clock = (clock + dt / 240) % 1;
  if (started && !finished && !showMap) {
    let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    let dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    const len = Math.hypot(dx, dy) || 1;
    const water = isWater(player.x, player.y), road = onRoad(player);
    let speed = water ? 300 : road ? 330 : 215;      // boat, cart, feet
    if (keys.shift) speed *= 1.45;
    if (isCrag(player.x, player.y) && !road) speed *= 0.62;
    player.moving = dx !== 0 || dy !== 0;
    if (player.moving) {
      dialogue = null;
      player.x = clamp(player.x + dx / len * speed * dt, 40, WORLD.w - 40);
      player.y = clamp(player.y + dy / len * speed * dt, 40, WORLD.h - 40);
      if (dx) player.dir = Math.sign(dx);
      player.phase += dt * (water || road ? 4 : 9);
    }
    for (const s of shellSpots) if (!s.taken && dist(player, s) < 44) {
      s.taken = true; shells++; chime(880 + shells * 30);
      say(`Tide shell ${shells} of 12 — it still remembers the sea.`);
    }
  }
  draw(now);
  requestAnimationFrame(update);
}

// ---- Drawing -------------------------------------------------------------
function cam() {
  return {
    x: clamp(player.x - W / 2, 0, WORLD.w - W),
    y: clamp(player.y - H / 2, 0, WORLD.h - H),
  };
}
function terrain(c) {
  const step = 40;
  for (let sy = 0; sy < H; sy += step) for (let sx = 0; sx < W; sx += step) {
    const x = sx + c.x, y = sy + c.y, h = hash(Math.floor(x / step), Math.floor(y / step));
    let fill;
    if (isWater(x, y)) fill = h > 0.5 ? '#3d7ea6' : '#4789b0';
    else if (isSand(x, y)) fill = '#e3cf9e';
    else if (isCrag(x, y)) fill = h > 0.5 ? '#8d8a94' : '#7c7887';
    else if (isForest(x, y)) fill = h > 0.5 ? '#4d7a4a' : '#558452';
    else fill = h > 0.66 ? '#86b06d' : h > 0.33 ? '#7da865' : '#93ba77';
    ctx.fillStyle = fill;
    ctx.fillRect(sx, sy, step + 1, step + 1);
  }
  // Causeways
  ctx.strokeStyle = '#cbb27f'; ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach((p, i) => i ? ctx.lineTo(p.x - c.x, p.y - c.y) : ctx.moveTo(p.x - c.x, p.y - c.y));
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(120,90,50,.45)'; ctx.lineWidth = 3; ctx.setLineDash([16, 14]);
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach((p, i) => i ? ctx.lineTo(p.x - c.x, p.y - c.y) : ctx.moveTo(p.x - c.x, p.y - c.y));
    ctx.stroke();
  }
  ctx.setLineDash([]);
}
function scatter(c) {
  const cell = 90;
  for (let gy = Math.floor(c.y / cell); gy * cell < c.y + H; gy++)
    for (let gx = Math.floor(c.x / cell); gx * cell < c.x + W; gx++) {
      const x = gx * cell + hash(gx, gy) * 60, y = gy * cell + hash(gy, gx) * 60;
      const sx = x - c.x, sy = y - c.y;
      if (isWater(x, y) || onRoad({ x, y })) continue;
      if (LANDMARKS.some(l => Math.hypot(l.x - x, l.y - y) < 170)) continue;
      if (isForest(x, y) || hash(gx, gy * 3) > 0.82) {
        ctx.fillStyle = '#5a4230'; ctx.fillRect(sx - 3, sy, 6, 16);
        ctx.fillStyle = isForest(x, y) ? '#2f5d3a' : '#3e7048';
        ctx.beginPath(); ctx.moveTo(sx, sy - 44); ctx.lineTo(sx - 20, sy + 6); ctx.lineTo(sx + 20, sy + 6); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx, sy - 58); ctx.lineTo(sx - 14, sy - 18); ctx.lineTo(sx + 14, sy - 18); ctx.fill();
      } else if (isCrag(x, y)) {
        ctx.fillStyle = '#6d6878';
        ctx.beginPath(); ctx.moveTo(sx - 22, sy + 10); ctx.lineTo(sx, sy - 26); ctx.lineTo(sx + 24, sy + 10); ctx.fill();
        ctx.fillStyle = '#e8e6ef';
        ctx.beginPath(); ctx.moveTo(sx - 8, sy - 12); ctx.lineTo(sx, sy - 26); ctx.lineTo(sx + 9, sy - 12); ctx.fill();
      } else if (hash(gx * 5, gy) > 0.8) {
        ctx.fillStyle = ['#e8e3f2', '#f2d38a', '#e5a3b4'][Math.floor(hash(gx, gy) * 3)];
        ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 7); ctx.arc(sx + 9, sy + 5, 3, 0, 7); ctx.fill();
      }
    }
}
function building(l, c, now) {
  const x = l.x - c.x, y = l.y - c.y;
  if (x < -220 || x > W + 220 || y < -260 || y > H + 220) return;
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 46, 78, 16, 0, 0, 7); ctx.fill();
  if (l.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#c6503f' : '#f3ead8'; ctx.fillRect(x - 26 + i * 2, y - 150 + i * 38, 52 - i * 4, 38); }
    ctx.fillStyle = '#33414e'; ctx.fillRect(x - 20, y - 178, 40, 30);
    const glow = 0.5 + Math.sin(now / 600) * 0.25;
    ctx.fillStyle = `rgba(255,214,120,${glow})`;
    ctx.beginPath(); ctx.arc(x, y - 163, 34, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, y - 163, 11, 0, 7); ctx.fill();
  } else if (l.kind === 'mill') {
    ctx.fillStyle = '#e8dcc2'; ctx.fillRect(x - 44, y - 110, 88, 150);
    ctx.fillStyle = '#8a5a3b'; ctx.beginPath(); ctx.moveTo(x - 56, y - 110); ctx.lineTo(x, y - 158); ctx.lineTo(x + 56, y - 110); ctx.fill();
    ctx.save(); ctx.translate(x, y - 118); ctx.rotate(now / 2600);
    ctx.strokeStyle = '#f3ead8'; ctx.lineWidth = 9;
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -86); ctx.stroke(); ctx.fillStyle = '#d9c9a3'; ctx.fillRect(2, -86, 26, 52); }
    ctx.restore();
  } else if (l.kind === 'observatory') {
    ctx.fillStyle = '#cfd4dd'; ctx.fillRect(x - 52, y - 80, 104, 120);
    ctx.fillStyle = '#7e8aa0'; ctx.beginPath(); ctx.arc(x, y - 80, 56, Math.PI, 0); ctx.fill();
    ctx.save(); ctx.translate(x + 8, y - 108); ctx.rotate(-0.6);
    ctx.fillStyle = '#c9a24d'; ctx.fillRect(0, -9, 96, 18); ctx.fillStyle = '#8a6d2f'; ctx.fillRect(88, -12, 14, 24);
    ctx.restore();
  } else if (l.kind === 'shrine') {
    ctx.fillStyle = '#d8d2c4';
    for (const dx of [-56, -20, 20, 56]) ctx.fillRect(x + dx - 8, y - 96, 16, 136);
    ctx.fillStyle = '#9b8f78'; ctx.fillRect(x - 84, y - 118, 168, 22);
    ctx.beginPath(); ctx.moveTo(x - 92, y - 118); ctx.lineTo(x, y - 158); ctx.lineTo(x + 92, y - 118); ctx.fill();
    ctx.fillStyle = '#7fb3c8'; ctx.beginPath(); ctx.ellipse(x, y + 30, 46, 12, 0, 0, 7); ctx.fill();
  } else { // market: three stalls and a bell post
    const cols = ['#c6503f', '#3e7d8c', '#c9a24d'];
    [-96, 0, 96].forEach((dx, i) => {
      ctx.fillStyle = '#e8dcc2'; ctx.fillRect(x + dx - 42, y - 52, 84, 92);
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.moveTo(x + dx - 54, y - 52); ctx.lineTo(x + dx, y - 96); ctx.lineTo(x + dx + 54, y - 52); ctx.fill();
      ctx.fillStyle = '#fff6e0'; ctx.fillRect(x + dx - 30, y - 6, 60, 8);
    });
    ctx.fillStyle = '#5a4230'; ctx.fillRect(x - 4, y - 168, 8, 70);
    ctx.fillStyle = '#c9a24d'; ctx.beginPath(); ctx.arc(x, y - 172, 15, 0, 7); ctx.fill();
  }
  // Keeper + nameplate
  person(x + 74, y + 34, '#7a4a8c', 1, 0);
  ctx.font = '600 19px Georgia'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,32,43,.72)';
  const wdt = ctx.measureText(l.name).width + 22;
  ctx.beginPath(); ctx.roundRect(x - wdt / 2, y + 58, wdt, 28, 8); ctx.fill();
  ctx.fillStyle = '#f6ecd4'; ctx.fillText(l.name, x, y + 78);
  if (target() && target().id === l.id && !finished) {
    const bob = Math.sin(now / 300) * 6;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.moveTo(x, y - 212 + bob); ctx.lineTo(x - 13, y - 240 + bob); ctx.lineTo(x + 13, y - 240 + bob); ctx.fill();
  }
}
function person(x, y, coat, dir, phase) {
  const bob = Math.abs(Math.sin(phase)) * 4;
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(x, y + 26, 18, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x + Math.sin(phase) * 11, y + 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x - Math.sin(phase) * 11, y + 26); ctx.stroke();
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.roundRect(x - 13, y - 22 - bob, 26, 34, 9); ctx.fill();
  ctx.fillStyle = '#f0c8a0'; ctx.beginPath(); ctx.arc(x, y - 34 - bob, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#c6503f'; // courier cap
  ctx.beginPath(); ctx.arc(x, y - 38 - bob, 12, Math.PI, 0); ctx.fill();
  ctx.fillRect(x + (dir > 0 ? 4 : -18), y - 40 - bob, 14, 4);
}
function drawPlayer(c) {
  const x = player.x - c.x, y = player.y - c.y;
  const water = isWater(player.x, player.y), road = onRoad(player);
  if (water) {
    ctx.fillStyle = '#8a5a3b';
    ctx.beginPath(); ctx.moveTo(x - 46, y + 16); ctx.lineTo(x + 46, y + 16); ctx.lineTo(x + 30, y + 36); ctx.lineTo(x - 30, y + 36); ctx.fill();
    ctx.fillStyle = '#f3ead8';
    ctx.beginPath(); ctx.moveTo(x, y - 62); ctx.lineTo(x, y + 8); ctx.lineTo(x + 34 * player.dir, y + 8); ctx.fill();
    ctx.strokeStyle = '#5a4230'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y - 66); ctx.lineTo(x, y + 16); ctx.stroke();
    person(x - 14 * player.dir, y - 6, '#2e6f7e', player.dir, 0);
  } else if (road) {
    ctx.fillStyle = '#a4713f'; ctx.fillRect(x - 40, y + 2, 80, 26);
    ctx.fillStyle = '#c6503f'; ctx.fillRect(x - 34, y - 16, 46, 20); // parcels
    ctx.fillStyle = '#c9a24d'; ctx.fillRect(x + 16, y - 12, 20, 16);
    for (const dx of [-28, 28]) {
      ctx.fillStyle = '#4a3826'; ctx.beginPath(); ctx.arc(x + dx, y + 34, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#d9c9a3'; ctx.beginPath(); ctx.arc(x + dx, y + 34, 5, 0, 7); ctx.fill();
    }
    person(x + 52 * player.dir, y - 4, '#2e6f7e', player.dir, player.phase);
  } else {
    person(x, y, '#2e6f7e', player.dir, player.moving ? player.phase : 0);
    ctx.fillStyle = '#c6503f'; ctx.fillRect(x - 20 * player.dir - 8, y - 26, 17, 15); // parcel on the back
  }
}
function minimap(now) {
  const mw = 300, mh = 225, mx = W - mw - 18, my = 18, sx = mw / WORLD.w, sy = mh / WORLD.h;
  ctx.fillStyle = 'rgba(246,236,212,.94)';
  ctx.beginPath(); ctx.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 12); ctx.fill();
  for (let gy = 0; gy < 30; gy++) for (let gx = 0; gx < 40; gx++) {
    const x = gx * 80 + 40, y = gy * 80 + 40;
    ctx.fillStyle = isWater(x, y) ? '#7fb3c8' : isCrag(x, y) ? '#a49fb0' : isForest(x, y) ? '#6d9a63' : '#b7cf9a';
    ctx.fillRect(mx + gx * mw / 40, my + gy * mh / 30, mw / 40 + 1, mh / 30 + 1);
  }
  ctx.strokeStyle = '#a4713f'; ctx.lineWidth = 2;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach((p, i) => i ? ctx.lineTo(mx + p.x * sx, my + p.y * sy) : ctx.moveTo(mx + p.x * sx, my + p.y * sy));
    ctx.stroke();
  }
  for (const l of LANDMARKS) {
    ctx.fillStyle = target() && target().id === l.id ? '#c6503f' : '#33414e';
    ctx.beginPath(); ctx.arc(mx + l.x * sx, my + l.y * sy, target() && target().id === l.id ? 6 + Math.sin(now / 250) * 2 : 4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#ffd76a'; ctx.strokeStyle = '#33414e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + player.x * sx, my + player.y * sy, 6, 0, 7); ctx.fill(); ctx.stroke();
}
function hud(now) {
  ctx.fillStyle = 'rgba(16,32,43,.78)';
  ctx.beginPath(); ctx.roundRect(18, 18, 470, 104, 12); ctx.fill();
  ctx.textAlign = 'left'; ctx.fillStyle = '#f6ecd4';
  ctx.font = '700 24px Georgia'; ctx.fillText('Saltmarsh Atlas', 38, 52);
  ctx.font = '18px Georgia'; ctx.fillStyle = '#cfe3d8';
  const quest = finished ? 'Route complete — the atlas is whole.'
    : `Parcel ${Math.min(stage + 1, 5)} of 5 → ${target().name} (${Math.round(dist(player, target()) / 10)} paces)`;
  ctx.fillText(quest, 38, 82);
  ctx.fillText(`Tide shells ${shells}/12   ·   ${isWater(player.x, player.y) ? 'by boat' : onRoad(player) ? 'by cart' : 'on foot'}`, 38, 108);
  if (message && now < messageUntil) {
    ctx.font = '19px Georgia';
    const wdt = ctx.measureText(message).width + 36;
    ctx.fillStyle = 'rgba(16,32,43,.82)';
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, H - 64, wdt, 42, 10); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.fillText(message, W / 2, H - 37);
  }
  if (dialogue) {
    ctx.fillStyle = 'rgba(246,236,212,.97)';
    ctx.beginPath(); ctx.roundRect(W / 2 - 430, H - 196, 860, 118, 14); ctx.fill();
    ctx.strokeStyle = '#a4713f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = '#7a4a2b';
    ctx.font = '700 21px Georgia'; ctx.fillText(`${dialogue.keeper} · ${dialogue.name}`, W / 2 - 398, H - 158);
    ctx.fillStyle = '#33414e'; ctx.font = '20px Georgia';
    wrap(dialogue.line, W / 2 - 398, H - 126, 796, 27);
  }
}
function wrap(text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { ctx.fillText(line, x, y); y += lh; line = ''; }
    line += w + ' ';
  }
  ctx.fillText(line, x, y);
}
function fullMap() {
  ctx.fillStyle = 'rgba(16,32,43,.55)'; ctx.fillRect(0, 0, W, H);
  const mw = 980, mh = 735, mx = (W - mw) / 2, my = (H - mh) / 2, sx = mw / WORLD.w, sy = mh / WORLD.h;
  ctx.fillStyle = '#f6ecd4'; ctx.beginPath(); ctx.roundRect(mx - 14, my - 14, mw + 28, mh + 28, 16); ctx.fill();
  for (let gy = 0; gy < 60; gy++) for (let gx = 0; gx < 80; gx++) {
    const x = gx * 40 + 20, y = gy * 40 + 20;
    ctx.fillStyle = isWater(x, y) ? '#7fb3c8' : isSand(x, y) ? '#e3cf9e' : isCrag(x, y) ? '#a49fb0' : isForest(x, y) ? '#6d9a63' : '#b7cf9a';
    ctx.fillRect(mx + gx * mw / 80, my + gy * mh / 60, mw / 80 + 1, mh / 60 + 1);
  }
  ctx.strokeStyle = '#a4713f'; ctx.lineWidth = 3;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach((p, i) => i ? ctx.lineTo(mx + p.x * sx, my + p.y * sy) : ctx.moveTo(mx + p.x * sx, my + p.y * sy));
    ctx.stroke();
  }
  ctx.strokeStyle = '#c6503f'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(mx + player.x * sx, my + player.y * sy);
  if (target()) ctx.lineTo(mx + target().x * sx, my + target().y * sy);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '600 19px Georgia'; ctx.textAlign = 'center';
  for (const l of LANDMARKS) {
    ctx.fillStyle = '#c6503f'; ctx.beginPath(); ctx.arc(mx + l.x * sx, my + l.y * sy, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#33414e'; ctx.fillText(l.name, mx + l.x * sx, my + l.y * sy - 14);
  }
  ctx.fillStyle = '#ffd76a'; ctx.strokeStyle = '#33414e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + player.x * sx, my + player.y * sy, 9, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(246,236,212,.92)';
  ctx.beginPath(); ctx.roundRect(W / 2 - 230, my + 10, 460, 40, 10); ctx.fill();
  ctx.fillStyle = '#33414e'; ctx.font = '700 25px Georgia';
  ctx.fillText('The Saltmarsh Atlas — M to fold', W / 2, my + 38);
}
function draw(now) {
  const c = cam();
  terrain(c); scatter(c);
  for (const s of shellSpots) if (!s.taken) {
    const x = s.x - c.x, y = s.y - c.y;
    if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
    ctx.fillStyle = '#f6e7f0'; ctx.strokeStyle = '#c98aa8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 11, Math.PI, 0); ctx.lineTo(x, y + 4); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x - 8, y - 8); ctx.moveTo(x, y + 3); ctx.lineTo(x + 8, y - 8); ctx.stroke();
  }
  for (const l of LANDMARKS) building(l, c, now);
  drawPlayer(c);
  // Day tint: dawn gold, noon clear, dusk amber, night blue.
  const day = Math.sin(clock * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  ctx.fillStyle = `rgba(24,36,84,${(1 - day) * 0.34})`; ctx.fillRect(0, 0, W, H);
  if (clock > 0.68 && clock < 0.86) { ctx.fillStyle = 'rgba(255,150,70,.13)'; ctx.fillRect(0, 0, W, H); }
  minimap(now); hud(now);
  if (showMap) fullMap();
  if (!started) {
    ctx.fillStyle = 'rgba(16,32,43,.66)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.fillStyle = '#f6ecd4';
    ctx.font = '700 72px Georgia'; ctx.fillText('Saltmarsh Atlas', W / 2, 300);
    ctx.font = 'italic 30px Georgia'; ctx.fillStyle = '#ffe9a8';
    ctx.fillText('The Tidebound Courier', W / 2, 352);
    ctx.font = '22px Georgia'; ctx.fillStyle = '#cfe3d8';
    wrap('Carry five parcels across one small, whole valley — market, lighthouse, mill, observatory, shrine — on foot, by cart and by boat. Gather the twelve tide shells the water left behind.',
      W / 2 - 380, 420, 760, 32);
    ctx.font = '700 26px Georgia'; ctx.fillStyle = '#ffd76a';
    ctx.fillText('Press Enter to take the road', W / 2, 560);
  }
  if (finished) {
    ctx.fillStyle = 'rgba(16,32,43,.6)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.fillStyle = '#f6ecd4';
    ctx.font = '700 58px Georgia'; ctx.fillText('The Atlas Is Whole', W / 2, 330);
    ctx.font = '25px Georgia'; ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`Five parcels delivered · ${shells} of 12 tide shells gathered`, W / 2, 392);
    ctx.font = '21px Georgia'; ctx.fillStyle = '#cfe3d8';
    ctx.fillText('Wren stamps the last page: “Walked true.”  Refresh to walk it again.', W / 2, 448);
  }
}
requestAnimationFrame(update);
