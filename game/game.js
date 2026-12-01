// Sunpetal Garden — a cozy gardening game.
// Plant seeds in twelve beds, keep the soil wet, harvest ripe crops and sell
// them at the market stall. Crops ripen on different schedules, soil water
// and fertility carry from day to day, and each season favours different
// crops. Keyboard: 1 watering can, 2 seeds, 3 basket, 4 shovel, Space end day,
// B shop, S sell all. Mouse: click a bed to use the tool in hand.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;

// ---------- crops ----------
const CROPS = {
  sunpetal: { name: 'Sunpetal', days: 3, seedCost: 4, sell: 12, color: '#ffcf3d', petal: '#ffd94d', leaf: '#3f9e4d', season: 1, blurb: 'Fast golden bloom. Loves Summer.' },
  carrot:   { name: 'Star Carrot', days: 4, seedCost: 5, sell: 20, color: '#ff8a3d', petal: '#ffb347', leaf: '#57b25e', season: 0, blurb: 'Crisp and sweet. Loves Spring.' },
  moonberry:{ name: 'Moonberry', days: 5, seedCost: 8, sell: 30, color: '#8f7bff', petal: '#b7a6ff', leaf: '#4c8a5a', season: 2, blurb: 'Glows at dusk. Loves Autumn.' },
  melon:    { name: 'Dew Melon', days: 6, seedCost: 10, sell: 42, color: '#7ed957', petal: '#a8e063', leaf: '#3e8f4f', season: 1, blurb: 'Juicy and heavy. Loves Summer.' },
  pumpkin:  { name: 'Ember Pumpkin', days: 7, seedCost: 12, sell: 58, color: '#ff6b2d', petal: '#ff9a4d', leaf: '#4a7d3a', season: 2, blurb: 'Slow, huge, worth it. Loves Autumn.' },
};
const CROP_ORDER = ['sunpetal', 'carrot', 'moonberry', 'melon', 'pumpkin'];
const SEASONS = [
  { name: 'Spring', sky: ['#bfe8ff', '#e8f7d9'], grass: '#7cc46a', hill: '#8fd07a', sun: '#fff3a0' },
  { name: 'Summer', sky: ['#8fd4ff', '#fff3c4'], grass: '#69bd55', hill: '#7ccb6d', sun: '#ffe45c' },
  { name: 'Autumn', sky: ['#ffd9a0', '#ffeecf'], grass: '#a8b356', hill: '#c2a95e', sun: '#ffb347' },
  { name: 'Winter', sky: ['#cfe3f5', '#eef4fa'], grass: '#b9cdb4', hill: '#d5e2d2', sun: '#fff8d6' },
];
const DAYS_PER_SEASON = 28;
const SEASON_DAYS = 112;

// ---------- helpers ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(20261202);
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

// ---------- state ----------
function freshPlot() { return { crop: null, growth: 0, water: 0.5, fert: 1 }; }
function freshState() {
  return {
    day: 1, coins: 48, water: 10, waterMax: 10,
    tool: 'can', selectedSeed: 'sunpetal',
    seeds: { sunpetal: 6, carrot: 5, moonberry: 4, melon: 2, pumpkin: 3 },
    harvest: { sunpetal: 0, carrot: 0, moonberry: 0, melon: 0, pumpkin: 0 },
    plots: Array.from({ length: 12 }, freshPlot),
    weather: 'sunny', rainTomorrow: false,
    orders: [], message: 'Welcome to Sunpetal Garden! Plant a seed, water it, harvest when ripe.',
    msgT: 0, shopOpen: false, over: false, won: false,
    mouse: { x: -1, y: -1, plot: -1 },
    dayFlash: 0, sparkles: [],
  };
}
let S = freshState();

function seasonIndex() { return Math.floor((S.day - 1) / DAYS_PER_SEASON) % 4; }
function dayInSeason() { return ((S.day - 1) % DAYS_PER_SEASON) + 1; }
function seasonOf(day) { return Math.floor((day - 1) / DAYS_PER_SEASON) % 4; }
function stageOf(p) {
  if (!p.crop) return -1;
  return Math.min(4, Math.floor(p.growth * 5));
}
function stageName(n) { return ['Seed', 'Sprout', 'Growing', 'Blooming', 'RIPE'][n] || ''; }

function newOrders() {
  const kinds = CROP_ORDER.slice();
  const out = [];
  for (let i = 0; i < 3; i++) {
    const k = kinds.splice(Math.floor(rng() * kinds.length), 1)[0];
    const n = 2 + Math.floor(rng() * 3);
    out.push({ crop: k, need: n, have: 0, pay: n * CROPS[k].sell + 15 + Math.floor(rng() * 20), done: false });
  }
  return out;
}
S.orders = newOrders();

function say(msg) { S.message = msg; S.msgT = 420; }

// ---------- audio (tiny WebAudio synth, no files) ----------
let AC = null;
function beep(freq, dur, type, vol) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.08, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* sound off */ }
}
function sfx(kind) {
  if (kind === 'plant') { beep(420, 0.12, 'triangle', 0.09); setTimeout(() => beep(560, 0.1, 'triangle', 0.07), 70); }
  if (kind === 'water') { beep(880, 0.08, 'sine', 0.05); setTimeout(() => beep(660, 0.12, 'sine', 0.05), 90); }
  if (kind === 'harvest') { beep(523, 0.1, 'triangle', 0.1); setTimeout(() => beep(784, 0.16, 'triangle', 0.1), 80); }
  if (kind === 'coin') { beep(988, 0.09, 'square', 0.05); setTimeout(() => beep(1319, 0.14, 'square', 0.05), 80); }
  if (kind === 'bad') beep(180, 0.18, 'sawtooth', 0.05);
  if (kind === 'day') { beep(392, 0.12, 'triangle', 0.08); setTimeout(() => beep(523, 0.18, 'triangle', 0.08), 110); }
}

// ---------- layout ----------
// Left panel 0..250, garden 262..1010, right panel 1022..1280. Top bar 0..64.
const BED = { x0: 268, y0: 118, cols: 4, rows: 3, w: 176, h: 128, gapX: 10, gapY: 12 };
function plotRect(i) {
  const c = i % BED.cols, r = Math.floor(i / BED.cols);
  return { x: BED.x0 + c * (BED.w + BED.gapX), y: BED.y0 + r * (BED.h + BED.gapY), w: BED.w, h: BED.h };
}
function plotAt(x, y) {
  for (let i = 0; i < 12; i++) {
    const r = plotRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}
const BTN = {
  endDay: { x: 1030, y: 434, w: 232, h: 46 },
  sell: { x: 1030, y: 380, w: 112, h: 46 },
  shop: { x: 1150, y: 380, w: 112, h: 46 },
};
function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

// ---------- actions ----------
function growthRate(crop, day) {
  const c = CROPS[crop];
  let rate = 1 / c.days;
  if (seasonOf(day) === c.season) rate *= 1.5;      // favourite season grows faster
  if (seasonOf(day) === 3) rate *= 0.6;             // winter is slow for everything
  return rate;
}
function plant(i) {
  const p = S.plots[i], k = S.selectedSeed;
  if (p.crop) { say('That bed is already planted. Harvest or clear it first.'); sfx('bad'); return; }
  if (S.seeds[k] <= 0) { say('No ' + CROPS[k].name + ' seeds left — open the shop (B) to buy more.'); sfx('bad'); return; }
  S.seeds[k]--; p.crop = k; p.growth = 0; p.water = Math.max(p.water, 0.4);
  say('Planted ' + CROPS[k].name + ' — keep its soil wet and it ripens in ~' + CROPS[k].days + ' days.');
  sfx('plant');
}
function waterPlot(i) {
  const p = S.plots[i];
  if (S.water <= 0) { say('The can is empty! Click the pond to refill it.'); sfx('bad'); return; }
  if (!p.crop) { p.water = 1; S.water--; say('Watered an empty bed — the soil is ready for seeds.'); sfx('water'); return; }
  p.water = 1; S.water--;
  for (let n = 0; n < 6; n++) S.sparkles.push({ x: plotRect(i).x + 20 + rng() * 136, y: plotRect(i).y + 10 + rng() * 60, t: 0 });
  say('Splish! ' + CROPS[p.crop].name + ' is happily watered.');
  sfx('water');
}
function harvestPlot(i) {
  const p = S.plots[i];
  if (!p.crop) { say('Nothing to harvest here yet.'); sfx('bad'); return; }
  if (stageOf(p) < 4) { say(CROPS[p.crop].name + ' is ' + stageName(stageOf(p)).toLowerCase() + ' — not ripe yet. Wait a day or two.'); sfx('bad'); return; }
  const k = p.crop;
  S.harvest[k]++; p.fert = Math.max(0.3, p.fert - 0.25);
  S.plots[i] = { crop: null, growth: 0, water: p.water * 0.6, fert: p.fert };
  let filled = false;
  for (const o of S.orders) if (!o.done && o.crop === k) { o.have++; if (o.have >= o.need) { o.done = true; S.coins += o.pay; say('Order complete! +' + o.pay + ' coins for ' + o.need + ' ' + CROPS[k].name + '.'); sfx('coin'); filled = true; } }
  if (!filled) say('Harvested a ' + CROPS[k].name + '! Sell it at the stall or fill an order.');
  sfx('harvest');
}
function clearPlot(i) {
  const p = S.plots[i];
  if (!p.crop) { say('That bed is already empty.'); return; }
  S.plots[i] = { crop: null, growth: 0, water: p.water, fert: Math.min(1, p.fert + 0.15) };
  say('Cleared the bed. Fresh soil, ready to plant.');
  sfx('plant');
}
function useToolOnPlot(i) {
  if (S.tool === 'can') waterPlot(i);
  else if (S.tool === 'seeds') plant(i);
  else if (S.tool === 'basket') harvestPlot(i);
  else if (S.tool === 'shovel') clearPlot(i);
}
function refillCan() {
  if (S.water >= S.waterMax) { say('The can is already full.'); return; }
  S.water = S.waterMax;
  say('Can refilled at the pond. ' + S.waterMax + ' splashes ready.');
  sfx('water');
}
function sellAll() {
  let total = 0, n = 0;
  for (const k of CROP_ORDER) { total += S.harvest[k] * CROPS[k].sell; n += S.harvest[k]; S.harvest[k] = 0; }
  if (n === 0) { say('Nothing harvested to sell yet.'); sfx('bad'); return; }
  S.coins += total;
  say('Sold ' + n + ' crops at the market stall for ' + total + ' coins!');
  sfx('coin');
}
function buySeed(k, n) {
  const cost = CROPS[k].seedCost * n;
  if (S.coins < cost) { say('Not enough coins for ' + n + ' ' + CROPS[k].name + ' seeds (' + cost + 'c).'); sfx('bad'); return; }
  S.coins -= cost; S.seeds[k] += n;
  say('Bought ' + n + ' ' + CROPS[k].name + ' seeds for ' + cost + ' coins.');
  sfx('coin');
}
function endDay() {
  if (S.day >= SEASON_DAYS) { S.over = true; S.won = S.coins >= 300; say(S.won ? 'A year of harvests! The garden thrives.' : 'The year is over. A fine garden, if a modest purse.'); return; }
  const rainy = S.rainTomorrow || rng() < 0.18;
  S.day++;
  S.weather = rainy ? 'rainy' : (rng() < 0.25 ? 'cloudy' : 'sunny');
  S.rainTomorrow = rng() < 0.15;
  for (const p of S.plots) {
    if (!p.crop) { p.water = Math.max(0, p.water - 0.15); continue; }
    if (rainy) p.water = 1;
    else p.water = Math.max(0, p.water - 0.35);
    if (p.water > 0.25) p.growth = Math.min(1, p.growth + growthRate(p.crop, S.day) * p.fert);
    else p.growth = Math.min(1, p.growth + growthRate(p.crop, S.day) * 0.25); // thirsty crops crawl
  }
  if (S.day % DAYS_PER_SEASON === 1) {
    S.orders = newOrders();
    say('A new season begins: ' + SEASONS[seasonIndex()].name + '! Fresh market orders are in.' + (rainy ? ' Rain fell overnight.' : ''));
  } else {
    say(rainy ? 'Rain overnight — every bed is soaked.' : 'Day ' + S.day + ' dawns ' + S.weather + '. Water anything thirsty.');
  }
  S.dayFlash = 24;
  sfx('day');
}

// ---------- deterministic screenshot staging ----------
// ?shot=cover|play|harvest|shop — stages a rich mid-game garden so the
// screenshots show beds at several growth stages, the can in hand, both
// inventories and the season calendar, without playing.
function stageShot(name) {
  const R = mulberry32(name === 'cover' ? 7 : name === 'harvest' ? 21 : name === 'shop' ? 42 : 99);
  S.day = name === 'cover' ? 42 : name === 'play' ? 9 : name === 'harvest' ? 74 : 57;
  S.coins = name === 'cover' ? 236 : name === 'harvest' ? 412 : 128;
  S.water = 8;
  S.seeds = { sunpetal: 7, carrot: 5, moonberry: 6, melon: 3, pumpkin: 4 };
  S.harvest = { sunpetal: 6, carrot: 4, moonberry: 3, melon: 2, pumpkin: 1 };
  S.tool = name === 'harvest' ? 'basket' : 'can';
  S.selectedSeed = 'moonberry';
  S.weather = name === 'play' ? 'rainy' : 'sunny';
  const plan = name === 'harvest'
    ? ['pumpkin', 'pumpkin', 'melon', 'sunpetal', 'moonberry', 'carrot', 'sunpetal', 'melon', 'carrot', 'moonberry', 'pumpkin', 'sunpetal']
    : ['sunpetal', 'carrot', 'moonberry', 'pumpkin', 'melon', 'carrot', 'sunpetal', 'moonberry', 'pumpkin', 'melon', 'sunpetal', 'carrot'];
  const stages = name === 'harvest' ? [4, 4, 4, 3, 4, 4, 2, 4, 4, 3, 4, 4] : [0, 1, 2, 3, 4, 1, 2, 4, 0, 3, 4, 2];
  for (let i = 0; i < 12; i++) {
    const st = stages[i];
    S.plots[i] = { crop: plan[i], growth: (st + 0.35 + R() * 0.3) / 5, water: 0.35 + R() * 0.65, fert: 0.7 + R() * 0.3 };
    if (st === 0) S.plots[i].growth = 0.02;
    if (st === 4) S.plots[i].growth = 0.97;
  }
  S.orders = [
    { crop: 'moonberry', need: 3, have: 2, pay: 118, done: false },
    { crop: 'pumpkin', need: 2, have: 0, pay: 142, done: false },
    { crop: 'sunpetal', need: 4, have: 4, pay: 86, done: true },
  ];
  S.message = name === 'cover'
    ? 'Summer, Day 14 — the beds are bursting. Water the thirsty ones and harvest the ripe Sunpetals!'
    : name === 'harvest'
      ? 'Autumn harvest day! The basket is ready — pick the ripe Ember Pumpkins before dusk.'
      : 'A fine morning in the garden. Plant, water, harvest — the market stall is waiting.';
  S.shopOpen = name === 'shop';
}

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color, align, weight) {
  ctx.fillStyle = color || '#2b2118';
  ctx.font = (weight || 700) + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function ellipse(x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function leaf(x, y, s, ang, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

function drawSky() {
  const se = SEASONS[seasonIndex()];
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, se.sky[0]); g.addColorStop(1, se.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 300);
  // sun
  ctx.fillStyle = se.sun;
  ctx.beginPath(); ctx.arc(1150, 52, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,90,0.7)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(1150, 52, 40, 0, Math.PI * 2); ctx.stroke();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [cx, cy, s] of [[180, 46, 1], [520, 34, 0.7], [860, 58, 0.85]]) {
    ellipse(cx, cy, 42 * s, 15 * s, 'rgba(255,255,255,0.9)');
    ellipse(cx + 26 * s, cy + 4, 30 * s, 12 * s, 'rgba(255,255,255,0.9)');
    ellipse(cx - 28 * s, cy + 5, 26 * s, 11 * s, 'rgba(255,255,255,0.9)');
  }
  if (S.weather === 'rainy') {
    ctx.strokeStyle = 'rgba(90,140,200,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) { const x = (i * 67) % 1280, y = (i * 37) % 240 + 70; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 14); ctx.stroke(); }
  }
  // hills + grass
  ctx.fillStyle = se.hill;
  ctx.beginPath(); ctx.moveTo(0, 210); ctx.quadraticCurveTo(320, 150, 640, 205); ctx.quadraticCurveTo(960, 250, 1280, 190); ctx.lineTo(1280, 300); ctx.lineTo(0, 300); ctx.closePath(); ctx.fill();
  ctx.fillStyle = se.grass; ctx.fillRect(0, 260, W, H - 260);
  // grass tufts
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 2;
  for (let i = 0; i < 60; i++) { const x = (i * 97) % 1280, y = 640 + (i * 53) % 70; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y - 8); ctx.moveTo(x + 4, y); ctx.lineTo(x + 8, y - 7); ctx.stroke(); }
  // fence along the back
  ctx.fillStyle = '#b98d5a';
  for (let x = 270; x < 1020; x += 46) ctx.fillRect(x, 92, 8, 26);
  ctx.fillRect(262, 98, 756, 5); ctx.fillRect(262, 110, 756, 5);
  // pond (click to refill the can)
  ctx.fillStyle = '#4db2e8';
  ctx.beginPath(); ctx.ellipse(880, 620, 130, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7ccbf5';
  ctx.beginPath(); ctx.ellipse(880, 614, 108, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(860, 614, 60, 12, 0, 0.2, 2.6); ctx.stroke();
  text('POND — click to refill can', 880, 664, 13, '#1d4e6b', 'center', 800);
}

function drawCrop(cx, cy, crop, stage, t) {
  const c = CROPS[crop];
  const sway = Math.sin(t / 500 + cx) * 2;
  ctx.strokeStyle = '#2f7d3a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  if (stage === 0) {
    // seed mound
    ellipse(cx, cy + 8, 12, 5, '#8a6b46');
    ctx.fillStyle = '#e8d8a8';
    ctx.beginPath(); ctx.arc(cx - 4, cy + 4, 3, 0, Math.PI * 2); ctx.arc(cx + 5, cy + 6, 3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (stage === 1) {
    ctx.beginPath(); ctx.moveTo(cx, cy + 10); ctx.lineTo(cx + sway, cy - 8); ctx.stroke();
    leaf(cx - 7, cy - 4, 8, -0.6, c.leaf); leaf(cx + 7, cy - 4, 8, 0.6, c.leaf);
    return;
  }
  if (stage === 2) {
    ctx.beginPath(); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx + sway, cy - 22); ctx.stroke();
    leaf(cx - 11, cy - 6, 11, -0.7, c.leaf); leaf(cx + 11, cy - 8, 11, 0.7, c.leaf);
    leaf(cx - 8, cy - 16, 9, -0.5, c.leaf); leaf(cx + 9, cy - 18, 9, 0.5, c.leaf);
    return;
  }
  // stages 3-4: stem + fruit/flower by crop
  ctx.beginPath(); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx + sway, cy - 26); ctx.stroke();
  leaf(cx - 13, cy - 4, 12, -0.7, c.leaf); leaf(cx + 13, cy - 6, 12, 0.7, c.leaf);
  const fy = cy - 30 + (stage === 3 ? 6 : 0);
  const fx = cx + sway;
  if (crop === 'sunpetal') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ellipse(fx + Math.cos(a) * 13, fy + Math.sin(a) * 13, 8, 8, stage === 4 ? c.petal : '#ffe98a');
    }
    ellipse(fx, fy, 10, 10, stage === 4 ? '#c97b12' : '#d9a441');
    if (stage === 4) { ctx.fillStyle = '#7a4a00'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(fx - 5 + i * 2.5, fy - 2 + (i % 2) * 4, 1.2, 0, Math.PI * 2); ctx.fill(); } }
  } else if (crop === 'carrot') {
    leaf(fx - 8, fy - 6, 9, -0.8, '#57b25e'); leaf(fx + 8, fy - 6, 9, 0.8, '#57b25e'); leaf(fx, fy - 12, 9, 0, '#6fc46f');
    ellipse(fx, fy + 8, 11, 15, stage === 4 ? '#ff8a3d' : '#e8a06a');
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx - 6, fy + 4); ctx.lineTo(fx + 6, fy + 8); ctx.moveTo(fx - 6, fy + 12); ctx.lineTo(fx + 5, fy + 15); ctx.stroke();
  } else if (crop === 'moonberry') {
    for (const [bx, by, r] of [[-10, 2, 7], [10, 0, 7], [0, -8, 8], [-2, 8, 6], [12, 8, 5]]) {
      ellipse(fx + bx, fy + by, r, r, stage === 4 ? '#8f7bff' : '#b9a8d8');
      ellipse(fx + bx - 2, fy + by - 2, r * 0.35, r * 0.35, 'rgba(255,255,255,0.85)');
    }
    if (stage === 4) { ctx.strokeStyle = 'rgba(180,160,255,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(fx, fy, 20, 0, Math.PI * 2); ctx.stroke(); }
  } else if (crop === 'melon') {
    ellipse(fx, fy + 6, 18, 14, stage === 4 ? '#7ed957' : '#a9c98a');
    ctx.strokeStyle = 'rgba(0,80,0,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx - 8, fy - 4); ctx.quadraticCurveTo(fx - 4, fy + 10, fx - 6, fy + 18); ctx.moveTo(fx + 8, fy - 4); ctx.quadraticCurveTo(fx + 4, fy + 10, fx + 6, fy + 18); ctx.stroke();
  } else if (crop === 'pumpkin') {
    ellipse(fx, fy + 6, 20, 16, stage === 4 ? '#ff6b2d' : '#d99a5b');
    ctx.strokeStyle = 'rgba(120,40,0,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx - 9, fy - 6); ctx.quadraticCurveTo(fx - 5, fy + 8, fx - 7, fy + 20); ctx.moveTo(fx + 9, fy - 6); ctx.quadraticCurveTo(fx + 5, fy + 8, fx + 7, fy + 20); ctx.stroke();
    ctx.strokeStyle = '#3f7a2e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(fx, fy - 8); ctx.quadraticCurveTo(fx + 3, fy - 16, fx + 8, fy - 16); ctx.stroke();
  }
  if (stage === 4) {
    ctx.fillStyle = 'rgba(255,240,120,' + (0.5 + 0.3 * Math.sin(t / 240 + cx)) + ')';
    ctx.beginPath(); ctx.arc(fx, fy, 26, 0, Math.PI * 2); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawCropIcon(cx, cy, crop) {
  // Small tidy icon for inventory rows: a stem, leaves and the ripe fruit/flower.
  const c = CROPS[crop];
  ctx.strokeStyle = '#2f7d3a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy - 4); ctx.stroke();
  leaf(cx - 6, cy + 2, 6, -0.7, c.leaf); leaf(cx + 6, cy + 2, 6, 0.7, c.leaf);
  if (crop === 'sunpetal') {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ellipse(cx + Math.cos(a) * 7, cy - 8 + Math.sin(a) * 7, 4.5, 4.5, c.petal); }
    ellipse(cx, cy - 8, 5, 5, '#c97b12');
  } else if (crop === 'carrot') { ellipse(cx, cy + 2, 6, 8, '#ff8a3d'); }
  else if (crop === 'moonberry') { ellipse(cx - 4, cy - 6, 4.5, 4.5, '#8f7bff'); ellipse(cx + 5, cy - 8, 4.5, 4.5, '#8f7bff'); ellipse(cx, cy - 1, 4, 4, '#b7a6ff'); }
  else if (crop === 'melon') { ellipse(cx, cy, 9, 7, '#7ed957'); }
  else if (crop === 'pumpkin') { ellipse(cx, cy, 10, 8, '#ff6b2d'); }
}

// Panel geometry, shared by drawing and click handling.
const PANEL = { seedY0: 130, seedStep: 44, seedH: 40, harvestStep: 24, toolStep: 36, toolH: 32 };
function toolY0() { return PANEL.seedY0 + 5 * PANEL.seedStep + 6 + 26 + 5 * PANEL.harvestStep + 10 + 28; }

function drawBeds(t) {
  for (let i = 0; i < 12; i++) {
    const r = plotRect(i), p = S.plots[i];
    const wet = p.water;
    const soil = p.crop ? (wet > 0.5 ? '#5d4126' : '#7a5a38') : (wet > 0.5 ? '#6b4e2e' : '#8a6f4a');
    ctx.fillStyle = '#a9804f';
    rr(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12); ctx.fill();
    ctx.fillStyle = soil;
    rr(r.x, r.y, r.w, r.h, 10); ctx.fill();
    // furrows
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 3;
    for (let f = 1; f <= 3; f++) { ctx.beginPath(); ctx.moveTo(r.x + 12, r.y + f * 30); ctx.lineTo(r.x + r.w - 12, r.y + f * 30); ctx.stroke(); }
    // moisture bar
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(r.x + 10, r.y + r.h - 16, 60, 8, 4); ctx.fill();
    ctx.fillStyle = wet > 0.5 ? '#4db2e8' : wet > 0.25 ? '#e8b64d' : '#e85d4d';
    rr(r.x + 10, r.y + r.h - 16, 60 * wet, 8, 4); ctx.fill();
    // fertility dots
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let d = 0; d < Math.round(p.fert * 3); d++) { ctx.beginPath(); ctx.arc(r.x + r.w - 14 - d * 12, r.y + r.h - 12, 3, 0, Math.PI * 2); ctx.fill(); }
    if (p.crop) {
      drawCrop(r.x + r.w / 2, r.y + r.h / 2 + 6, p.crop, stageOf(p), t);
      // stage label
      const st = stageOf(p);
      const shortName = { sunpetal: 'Sunpetal', carrot: 'Carrot', moonberry: 'Moonberry', melon: 'Melon', pumpkin: 'Pumpkin' }[p.crop];
      ctx.fillStyle = st === 4 ? '#ffd94d' : 'rgba(255,255,255,0.92)';
      rr(r.x + 8, r.y + 8, 84, 20, 10); ctx.fill();
      text(shortName, r.x + 12, r.y + 19, 12, st === 4 ? '#7a4a00' : '#3a2a16', 'left', 800);
      if (st === 4) text('RIPE!', r.x + r.w - 10, r.y + 19, 13, '#7a4a00', 'right', 900);
      else text(stageName(st), r.x + r.w - 10, r.y + 19, 12, '#3a2a16', 'right', 800);
      // growth pips
      for (let g = 0; g < 5; g++) {
        ctx.fillStyle = g <= st ? '#8fd07a' : 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.arc(r.x + 18 + g * 12, r.y + r.h - 34, 4, 0, Math.PI * 2); ctx.fill();
      }
      if (p.water <= 0.25) {
        ctx.fillStyle = 'rgba(220,80,40,0.85)'; rr(r.x + r.w / 2 - 52, r.y + r.h - 46, 104, 22, 10); ctx.fill();
        text('💧 THIRSTY', r.x + r.w / 2, r.y + r.h - 35, 12, '#fff', 'center', 900);
      }
    } else {
      text('empty bed', r.x + r.w / 2, r.y + r.h / 2 - 6, 14, 'rgba(255,255,255,0.65)', 'center', 700);
      text('click to plant', r.x + r.w / 2, r.y + r.h / 2 + 14, 12, 'rgba(255,255,255,0.5)', 'center', 600);
    }
    if (S.mouse.plot === i) {
      ctx.strokeStyle = S.tool === 'can' ? '#4db2e8' : S.tool === 'basket' ? '#ffd94d' : '#fff';
      ctx.lineWidth = 3; rr(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 12); ctx.stroke();
    }
  }
}

// ---------- HUD ----------
function drawTopBar() {
  ctx.fillStyle = 'rgba(43,58,46,0.92)'; ctx.fillRect(0, 0, W, 64);
  text('🌻 SUNPETAL GARDEN', 16, 32, 26, '#ffd94d', 'left', 900);
  // coins
  ctx.fillStyle = '#fff3c4'; rr(330, 14, 130, 36, 18); ctx.fill();
  text('🪙 ' + S.coins + ' coins', 395, 33, 18, '#7a4a00', 'center', 900);
  // season calendar strip
  const se = SEASONS[seasonIndex()];
  text('SEASON CALENDAR', 500, 16, 11, '#cfe8c0', 'left', 800);
  for (let s = 0; s < 4; s++) {
    const x = 500 + s * 118;
    const cur = s === seasonIndex();
    ctx.fillStyle = cur ? '#ffd94d' : 'rgba(255,255,255,0.14)';
    rr(x, 24, 110, 30, 8); ctx.fill();
    text(SEASONS[s].name, x + 55, 39, 13, cur ? '#7a4a00' : '#dfeeda', 'center', cur ? 900 : 700);
    if (cur) {
      // day dots within the season
      for (let d = 0; d < DAYS_PER_SEASON; d++) {
        ctx.fillStyle = d < dayInSeason() ? '#fff' : 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(x + 8 + d * 3.5, 50, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  text('Day ' + S.day + ' / 112', 985, 22, 14, '#fff', 'left', 800);
  text(S.weather === 'rainy' ? '🌧 Rainy' : S.weather === 'cloudy' ? '☁️ Cloudy' : '☀️ Sunny', 985, 44, 13, '#cfe8c0', 'left', 700);
  // goal
  text('Goal: 300c by Day 112', 1270, 33, 12, '#ffd94d', 'right', 800);
}

function drawCanIcon(x, y, s, waterFrac) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // body
  ctx.fillStyle = '#4db2e8';
  ctx.beginPath(); ctx.moveTo(-14, -10); ctx.lineTo(14, -10); ctx.lineTo(12, 14); ctx.lineTo(-12, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2f8fc4'; ctx.fillRect(-14, -10, 28, 5);
  // spout
  ctx.strokeStyle = '#2f8fc4'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(26, -12); ctx.stroke();
  ctx.fillStyle = '#2f8fc4'; ctx.beginPath(); ctx.arc(27, -13, 4, 0, Math.PI * 2); ctx.fill();
  // handle
  ctx.strokeStyle = '#2f8fc4'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-16, 2, 8, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
  // water level
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-10, 10 - 18 * waterFrac, 20, 18 * waterFrac);
  ctx.restore();
}

function drawLeftPanel() {
  ctx.fillStyle = 'rgba(255,251,235,0.96)'; rr(10, 74, 240, 636, 14); ctx.fill();
  let y = 96;
  text('🌱 SEED POUCH', 20, y, 15, '#3a5a2e', 'left', 900); y += 8;
  text('click a seed to plant it', 20, y + 8, 11, '#7a8a6a', 'left', 600); y += 26;
  for (const k of CROP_ORDER) {
    const sel = S.selectedSeed === k;
    ctx.fillStyle = sel ? '#ffe9a8' : '#f4ecd4'; rr(18, y, 224, PANEL.seedH, 9); ctx.fill();
    if (sel) { ctx.strokeStyle = '#e8a020'; ctx.lineWidth = 2.5; rr(18, y, 224, PANEL.seedH, 9); ctx.stroke(); }
    drawCropIcon(42, y + 20, k);
    text(CROPS[k].name, 62, y + 13, 14, '#3a2a16', 'left', 800);
    text('x' + S.seeds[k] + '  ·  ' + CROPS[k].seedCost + 'c each  ·  sells ' + CROPS[k].sell + 'c', 62, y + 29, 11, '#6a5a3a', 'left', 600);
    y += PANEL.seedStep;
  }
  y += 6;
  text('🧺 HARVEST BASKET', 20, y, 15, '#3a5a2e', 'left', 900); y += 26;
  for (const k of CROP_ORDER) {
    drawCropIcon(42, y + 10, k);
    text(CROPS[k].name, 62, y + 11, 13, '#3a2a16', 'left', 700);
    text('x' + S.harvest[k] + '  →  ' + (S.harvest[k] * CROPS[k].sell) + 'c', 190, y + 11, 13, '#7a4a00', 'left', 800);
    y += PANEL.harvestStep;
  }
  y += 10;
  text('🛠 TOOLS  (keys 1–4)', 20, y, 15, '#3a5a2e', 'left', 900); y += 28;
  const tools = [
    { id: 'can', label: 'Watering Can', key: '1' },
    { id: 'seeds', label: 'Plant Seeds', key: '2' },
    { id: 'basket', label: 'Harvest Basket', key: '3' },
    { id: 'shovel', label: 'Shovel / Clear', key: '4' },
  ];
  for (const t of tools) {
    const sel = S.tool === t.id;
    ctx.fillStyle = sel ? '#cfe8ff' : '#eef3e4'; rr(18, y, 224, PANEL.toolH, 9); ctx.fill();
    if (sel) { ctx.strokeStyle = '#2f8fc4'; ctx.lineWidth = 2.5; rr(18, y, 224, PANEL.toolH, 9); ctx.stroke(); }
    if (t.id === 'can') drawCanIcon(40, y + 16, 0.75, S.water / S.waterMax);
    else if (t.id === 'seeds') drawCropIcon(40, y + 16, 'sunpetal');
    else if (t.id === 'basket') { ctx.fillStyle = '#b98d5a'; rr(28, y + 9, 26, 16, 5); ctx.fill(); ctx.strokeStyle = '#8a6b46'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(41, y + 9, 9, Math.PI, 0); ctx.stroke(); }
    else { ctx.strokeStyle = '#8a6b46'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(40, y + 5); ctx.lineTo(40, y + 20); ctx.stroke(); ctx.fillStyle = '#9aa5ad'; ctx.beginPath(); ctx.moveTo(32, y + 20); ctx.lineTo(48, y + 20); ctx.lineTo(44, y + 28); ctx.lineTo(36, y + 28); ctx.closePath(); ctx.fill(); }
    text(t.label + (t.id === 'can' ? '  💧 ' + S.water + '/' + S.waterMax : ''), 62, y + 17, 13, '#2b3a2e', 'left', sel ? 900 : 700);
    text('[' + t.key + ']', 226, y + 17, 12, '#7a8a6a', 'right', 700);
    y += PANEL.toolStep;
  }
  text('Water carries between days.', 20, y + 4, 11, '#7a8a6a', 'left', 600);
  text('Wet soil grows crops faster.', 20, y + 20, 11, '#7a8a6a', 'left', 600);
}

function drawRightPanel() {
  ctx.fillStyle = 'rgba(255,251,235,0.96)'; rr(1022, 74, 248, 636, 14); ctx.fill();
  let y = 96;
  text('📋 MARKET ORDERS', 1032, y, 15, '#3a5a2e', 'left', 900); y += 26;
  for (const o of S.orders) {
    ctx.fillStyle = o.done ? '#dff0d8' : '#fff8e0'; rr(1030, y, 232, 52, 9); ctx.fill();
    drawCropIcon(1052, y + 28, o.crop);
    text(CROPS[o.crop].name + '  ' + o.have + '/' + o.need, 1072, y + 16, 13, '#3a2a16', 'left', 800);
    text(o.done ? '✓ DONE  +' + o.pay + 'c' : 'reward ' + o.pay + ' coins', 1072, y + 36, 12, o.done ? '#2f7d3a' : '#7a4a00', 'left', 700);
    y += 60;
  }
  y += 4;
  text('🏪 MARKET STALL', 1032, y, 15, '#3a5a2e', 'left', 900); y += 22;
  text('Sell everything in your basket,', 1032, y + 8, 12, '#6a5a3a', 'left', 600); y += 16;
  text('or buy seeds in the shop.', 1032, y + 8, 12, '#6a5a3a', 'left', 600); y += 30;
  // sell + shop buttons
  ctx.fillStyle = '#e8a020'; rr(BTN.sell.x, BTN.sell.y, BTN.sell.w, BTN.sell.h, 10); ctx.fill();
  text('SELL ALL [S]', BTN.sell.x + 56, BTN.sell.y + 24, 14, '#fff', 'center', 900);
  ctx.fillStyle = '#3f9e4d'; rr(BTN.shop.x, BTN.shop.y, BTN.shop.w, BTN.shop.h, 10); ctx.fill();
  text('SHOP [B]', BTN.shop.x + 56, BTN.shop.y + 24, 14, '#fff', 'center', 900);
  // end day button
  ctx.fillStyle = '#2f7d3a'; rr(BTN.endDay.x, BTN.endDay.y, BTN.endDay.w, BTN.endDay.h, 10); ctx.fill();
  text('🌙 END DAY  [Space]', BTN.endDay.x + 116, BTN.endDay.y + 24, 16, '#fff', 'center', 900);
  y = BTN.endDay.y + 62;
  text('How to play', 1032, y, 13, '#3a5a2e', 'left', 900); y += 18;
  const tips = [
    '1. Pick a seed, click a bed.',
    '2. Water it — wet soil grows.',
    '3. Harvest when RIPE.',
    '4. Sell, or fill an order.',
    'Spring: Carrot · Summer: Sunpetal, Melon',
    'Autumn: Moonberry, Pumpkin',
    'Winter: everything grows slow.',
  ];
  for (const tip of tips) { text(tip, 1032, y, 11.5, '#5a6a4a', 'left', 600); y += 17; }
}

function drawMessageBar() {
  ctx.fillStyle = 'rgba(43,58,46,0.92)'; rr(262, 540, 748, 44, 10); ctx.fill();
  text('💬  ' + S.message, 278, 563, 15, '#fffbe8', 'left', 700);
  // tool in hand label
  const label = S.tool === 'can' ? 'Watering can in hand — click a bed to water it'
    : S.tool === 'seeds' ? 'Planting ' + CROPS[S.selectedSeed].name + ' seeds — click an empty bed'
    : S.tool === 'basket' ? 'Harvest basket in hand — click a RIPE crop to pick it'
    : 'Shovel in hand — click a bed to clear it';
  text('🖐 ' + label, 262, 600, 14, '#2b3a2e', 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; rr(262, 612, 748, 4, 2); ctx.fill();
}

function drawShop() {
  if (!S.shopOpen) return;
  ctx.fillStyle = 'rgba(20,30,22,0.6)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fffbe8'; rr(380, 130, 520, 440, 16); ctx.fill();
  ctx.strokeStyle = '#e8a020'; ctx.lineWidth = 3; rr(380, 130, 520, 440, 16); ctx.stroke();
  text('🌻 SEED SHOP', 640, 168, 24, '#3a5a2e', 'center', 900);
  text('Your coins: ' + S.coins + '  ·  click to buy 5 seeds  ·  [B] or Esc to close', 640, 196, 13, '#6a5a3a', 'center', 700);
  let y = 220;
  for (const k of CROP_ORDER) {
    ctx.fillStyle = '#f4ecd4'; rr(400, y, 480, 52, 10); ctx.fill();
    drawCropIcon(430, y + 28, k);
    text(CROPS[k].name, 460, y + 18, 16, '#3a2a16', 'left', 800);
    text(CROPS[k].blurb + '  ' + CROPS[k].days + ' days · sells ' + CROPS[k].sell + 'c', 460, y + 38, 11, '#6a5a3a', 'left', 600);
    ctx.fillStyle = '#3f9e4d'; rr(800, y + 10, 60, 32, 8); ctx.fill();
    text('5 × ' + (CROPS[k].seedCost * 5) + 'c', 830, y + 27, 13, '#fff', 'center', 900);
    y += 62;
  }
  text('Fertile soil grows faster — harvests wear beds out. Compost (shovel) restores them.', 640, 540, 12, '#6a5a3a', 'center', 600);
}

function drawGameOver() {
  if (!S.over) return;
  ctx.fillStyle = 'rgba(20,30,22,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fffbe8'; rr(390, 220, 500, 260, 16); ctx.fill();
  text(S.won ? '🌻 A GOLDEN YEAR!' : '🌿 THE YEAR ENDS', 640, 268, 28, '#3a5a2e', 'center', 900);
  text('You finished with ' + S.coins + ' coins.', 640, 312, 18, '#3a2a16', 'center', 700);
  text(S.won ? 'The market stall is famous — Sunpetal Garden thrives!' : 'A fine garden, if a modest purse. Try again for 300!', 640, 342, 15, '#6a5a3a', 'center', 600);
  text('Press R to play again', 640, 400, 15, '#2f7d3a', 'center', 800);
  ctx.fillStyle = '#e8a020'; rr(540, 424, 200, 40, 10); ctx.fill();
  text('PLAY AGAIN [R]', 640, 445, 15, '#fff', 'center', 900);
}

// ---------- main loop ----------
let lastT = 0;
function frame(t) {
  const dt = Math.min(50, t - (lastT || t));
  lastT = t;
  if (S.msgT > 0) S.msgT -= dt;
  if (S.dayFlash > 0) S.dayFlash -= 1;
  for (const sp of S.sparkles) sp.t += dt;
  S.sparkles = S.sparkles.filter(sp => sp.t < 500);
  draw(t);
  requestAnimationFrame(frame);
}
function draw(t) {
  ctx.clearRect(0, 0, W, H);
  drawSky();
  drawBeds(t);
  drawLeftPanel();
  drawRightPanel();
  drawTopBar();
  drawMessageBar();
  // sparkles
  for (const sp of S.sparkles) {
    ctx.fillStyle = 'rgba(120,200,255,' + (1 - sp.t / 500) + ')';
    ctx.beginPath(); ctx.arc(sp.x, sp.y + sp.t * 0.05, 3, 0, Math.PI * 2); ctx.fill();
  }
  // watering can follows the mouse when it is the tool in hand
  if (S.tool === 'can' && S.mouse.x >= 0 && S.mouse.plot >= 0) {
    drawCanIcon(S.mouse.x, S.mouse.y - 18, 1.1, S.water / S.waterMax);
    if (S.water > 0) {
      ctx.fillStyle = 'rgba(120,200,255,0.9)';
      for (let d = 0; d < 3; d++) {
        ctx.beginPath(); ctx.arc(S.mouse.x + 26 + d * 4, S.mouse.y + 2 + d * 7, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  drawShop();
  drawGameOver();
  if (S.dayFlash > 0) {
    ctx.fillStyle = 'rgba(255,250,200,' + (S.dayFlash / 24) * 0.35 + ')';
    ctx.fillRect(0, 0, W, H);
  }
  const status = document.getElementById('status');
  if (status) status.textContent = 'Day ' + S.day + ' of 112, ' + SEASONS[seasonIndex()].name + ', ' + S.coins + ' coins. ' + S.message;
}

// ---------- input ----------
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => {
  const p = canvasPos(e);
  S.mouse.x = p.x; S.mouse.y = p.y;
  S.mouse.plot = plotAt(p.x, p.y);
});
canvas.addEventListener('mouseleave', () => { S.mouse.x = -1; S.mouse.y = -1; S.mouse.plot = -1; });
canvas.addEventListener('click', (e) => {
  const p = canvasPos(e);
  if (S.over) { S = freshState(); S.orders = newOrders(); return; }
  if (S.shopOpen) {
    let y = 220;
    for (const k of CROP_ORDER) {
      if (p.x >= 800 && p.x <= 860 && p.y >= y + 10 && p.y <= y + 42) { buySeed(k, 5); return; }
      y += 62;
    }
    if (p.x < 380 || p.x > 900 || p.y < 130 || p.y > 570) S.shopOpen = false;
    return;
  }
  // left panel: seed rows
  if (p.x >= 18 && p.x <= 242) {
    let y = PANEL.seedY0;
    for (const k of CROP_ORDER) {
      if (p.y >= y && p.y <= y + PANEL.seedH) { S.selectedSeed = k; S.tool = 'seeds'; say('Holding ' + CROPS[k].name + ' seeds — click an empty bed to plant.'); sfx('plant'); return; }
      y += PANEL.seedStep;
    }
    let ty = toolY0();
    const tools = ['can', 'seeds', 'basket', 'shovel'];
    for (const tid of tools) {
      if (p.y >= ty && p.y <= ty + PANEL.toolH) { S.tool = tid; say(tid === 'can' ? 'Watering can in hand.' : tid === 'seeds' ? 'Planting ' + CROPS[S.selectedSeed].name + '.' : tid === 'basket' ? 'Harvest basket in hand.' : 'Shovel in hand.'); return; }
      ty += PANEL.toolStep;
    }
    return;
  }
  // pond refill
  const dx = p.x - 880, dy = p.y - 620;
  if ((dx * dx) / (130 * 130) + (dy * dy) / (34 * 34) <= 1) { refillCan(); return; }
  // right panel buttons
  if (inRect(p.x, p.y, BTN.sell)) { sellAll(); return; }
  if (inRect(p.x, p.y, BTN.shop)) { S.shopOpen = true; return; }
  if (inRect(p.x, p.y, BTN.endDay)) { endDay(); return; }
  // beds
  const i = plotAt(p.x, p.y);
  if (i >= 0) useToolOnPlot(i);
});
window.addEventListener('keydown', (e) => {
  if (e.key === '1') S.tool = 'can';
  else if (e.key === '2') S.tool = 'seeds';
  else if (e.key === '3') S.tool = 'basket';
  else if (e.key === '4') S.tool = 'shovel';
  else if (e.key === ' ') { e.preventDefault(); if (!S.shopOpen) endDay(); }
  else if (e.key === 'b' || e.key === 'B') S.shopOpen = !S.shopOpen;
  else if (e.key === 's' || e.key === 'S') sellAll();
  else if (e.key === 'Escape') S.shopOpen = false;
  else if ((e.key === 'r' || e.key === 'R') && S.over) { S = freshState(); S.orders = newOrders(); }
});

// ---------- boot ----------
(function boot() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (shot) stageShot(shot);
  requestAnimationFrame(frame);
})();
