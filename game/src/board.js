// EMBERWATCH board renderer: textured dawn-mountain tiles (seeded speckle,
// grass, worn stone path, layered pines, contoured hills, mossy ruin walls,
// a lit beacon tower with a light pool), fog creeping in from the edges,
// big characterful units, blue move tiles, red attack range, orange blast,
// dashed shot trajectories with a forecast tag, intent badges, HP bars.

import { BOARD_W, BOARD_H, terrainAt } from './maps.js';
import { STATUS_INFO } from './units.js';
import { key } from './rules.js';

// Design tile size; the canvas displays it scaled to 77.5px (775x620 board),
// because the board, not the side panel, owns the frame.
export const TILE = 72;
const DISPLAY_SCALE = 77.5 / 72;

// Dawn palette (v3): warm moss and stone ground instead of night slate, so
// terrain, orange keepers and bone Hollow separate at contact-sheet size.
// Blue move and red range overlays keep their meaning against the warm ground.
const C = {
  plainA: '#71804f', plainB: '#52623a', path: '#a08b62', pathLight: '#bfa87c',
  grass: '#4a7a44', grassLit: '#639654', pebble: '#9a9484', crack: 'rgba(30,28,16,0.55)',
  forest: '#2c5238', pine: '#35754e', pineLit: '#4da368', pineDark: '#1f4530',
  hill: '#8a7148', hillTop: '#b08d55', hillFace: '#755c38', rock: '#8d867a',
  water: '#2a7fa3', waterDeep: '#1c5d7d', waterLine: '#6fc3e0', foam: '#e2f2f8',
  bridge: '#966f3d', bridgeDark: '#6b4c26', bridgeLit: '#b98a4d',
  wall: '#7d7a72', wallDark: '#4c4a44', wallLit: '#9d9a92', moss: '#5c8a52',
  ember: '#ff7a26', emberDeep: '#c7500d', bone: '#f2ead6', boneShade: '#8d8271',
  ink: '#14100a', move: 'rgba(30,130,220,0.32)', moveEdge: '#c9ecff',
  range: 'rgba(220,50,35,0.30)', rangeEdge: '#ffb0a3',
  blast: 'rgba(255,138,26,0.32)', blastEdge: '#ffd28a',
  good: '#57b368', hurt: '#e23b2e', rim: 'rgba(255,178,107,0.85)',
};

// The worn stone path the watch walks: beacon to the east slope on maps 1
// and 3, both causeway approaches on map 2. Decoration only, move cost is
// still the plain tile underneath.
const PATH_TILES = [
  ['0,3', '2,3', '3,3', '4,3', '6,3', '7,3', '8,3', '9,3', '3,4', '2,4'],
  ['0,3', '2,3', '3,3', '6,3', '7,3', '8,3', '9,3', '3,4', '2,4'],
  ['0,3', '2,3', '3,3', '4,3', '5,3', '6,3', '9,3', '3,4', '2,4'],
];

// Small deterministic hash so tile speckle never flickers between frames.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return (h % 1000) / 1000;
}

export function drawBoard(ctx, state, timeMs) {
  ctx.setTransform(DISPLAY_SCALE, 0, 0, DISPLAY_SCALE, 0, 0);
  ctx.clearRect(0, 0, BOARD_W * TILE, BOARD_H * TILE);
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTerrain(ctx, state, x, y, timeMs);
  drawBeaconLight(ctx, state);
  drawOverlays(ctx, state);
  drawFog(ctx, state, timeMs, false);
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.drawY - b.drawY);
  for (const u of sorted) drawUnit(ctx, state, u, timeMs);
  drawTrajectory(ctx, state, timeMs);
  drawFog(ctx, state, timeMs, true);
  drawCursor(ctx, state);
  // HP bars and badges last, so tall silhouettes never bury them.
  for (const u of sorted) drawBadges(ctx, state, u);
  drawForecastTag(ctx, state);
  drawFloaters(ctx, state, timeMs);
}

// Warm light pool: tiles near a beacon tower catch its light, falling off
// with distance. Drawn under the move/range overlays so their borders win.
function drawBeaconLight(ctx, state) {
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    if (terrainAt(state.map, x, y) !== 'B') continue;
    const cx = x * TILE + 36, cy = y * TILE + 30;
    const pool = ctx.createRadialGradient(cx, cy, 8, cx, cy, TILE * 2.6);
    pool.addColorStop(0, 'rgba(255,154,31,0.30)');
    pool.addColorStop(0.55, 'rgba(255,122,38,0.13)');
    pool.addColorStop(1, 'rgba(255,122,38,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(cx - TILE * 2.6, cy - TILE * 2.6, TILE * 5.2, TILE * 5.2);
  }
}

// Fog banks creep from the board edges and corners, never over the centre
// where the fighting is. Back layer sits under units, front wisps only kiss
// the corners. Thicker on the Captain's map once reinforcements climb in.
function drawFog(ctx, state, timeMs, front) {
  const drift = state.reducedMotion ? 0 : Math.sin(timeMs / 2400) * 10;
  const thick = state.mapIndex === 2 && state.bossReinforced ? 1.5 : 1;
  const W = BOARD_W * TILE, H = BOARD_H * TILE;
  const banks = front
    ? [[-30, H - 26, 190, 44], [W + 20, H - 18, 200, 48], [W + 30, 20, 170, 40], [-40, 14, 160, 38]]
    : [[-60, 60, 300, 90], [W + 40, 130, 320, 100], [-50, H - 90, 320, 110],
       [W + 50, H - 70, 340, 110], [W / 2, -70, 420, 90], [W / 2, H + 60, 460, 100]];
  ctx.fillStyle = front
    ? 'rgba(255,222,180,' + (0.055 * thick) + ')'
    : 'rgba(255,222,180,' + (0.075 * thick) + ')';
  banks.forEach(([cx, cy, rx, ry], i) => {
    const ox = drift * (i % 2 ? -1 : 1);
    for (const [fx, fy, fr] of [[0, 0, 1], [-0.45, 0.18, 0.62], [0.45, 0.14, 0.7], [0.1, -0.22, 0.55]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox + fx * rx, cy + fy * ry, rx * fr, ry * fr, 0, 0, 7);
      ctx.fill();
    }
  });
}

function tileRect(ctx, x, y, inset = 0) {
  ctx.fillRect(x * TILE + inset, y * TILE + inset, TILE - inset * 2, TILE - inset * 2);
}

function drawTerrain(ctx, state, x, y, timeMs) {
  const t = terrainAt(state.map, x, y);
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = (x + y) % 2 ? C.plainA : C.plainB;
  if (t === 'F') ctx.fillStyle = C.forest;
  if (t === 'H') ctx.fillStyle = C.hill;
  if (t === '~') ctx.fillStyle = C.water;
  if (t === '=') ctx.fillStyle = C.bridge;
  if (t === '#') ctx.fillStyle = C.wallDark;
  if (t === 'B') ctx.fillStyle = '#3a3226';
  tileRect(ctx, x, y);
  // Seeded ground texture: a worn patch, speckles, pebbles, grass tufts and
  // the odd crack, all fixed per tile so nothing flickers between frames.
  const patch = hash(x, y, 31);
  ctx.fillStyle = patch > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.10)';
  ctx.beginPath();
  ctx.ellipse(px + 14 + hash(x, y, 32) * 44, py + 14 + hash(y, x, 33) * 44,
    16 + patch * 16, 10 + patch * 9, hash(x, y, 34) * 3, 0, 7);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.arc(px + 6 + hash(x, y, i) * 60, py + 6 + hash(y, x, i + 9) * 60, 1.4 + hash(x, y, i + 20) * 1.6, 0, 7);
    ctx.fill();
  }
  if (t === '.' || t === 'F') {
    for (let i = 0; i < 3; i++) {
      const gx = px + 8 + hash(x, y, 40 + i) * 56, gy = py + 14 + hash(y, x, 44 + i) * 50;
      ctx.strokeStyle = i ? C.grass : C.grassLit;
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (const lean of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + lean * 0.5, gy - 6, gx + lean, gy - 10 - hash(x, y, 48 + i) * 4);
        ctx.stroke();
      }
    }
    ctx.fillStyle = C.pebble;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash(x, y, 52 + i) * 52, py + 12 + hash(y, x, 54 + i) * 48,
        3.4, 2.3, hash(x, y, 56 + i) * 3, 0, 7);
      ctx.fill();
    }
  }
  if (hash(x, y, 60) > 0.62 && t === '.') {
    const cx0 = px + 12 + hash(x, y, 61) * 30, cy0 = py + 14 + hash(y, x, 62) * 40;
    ctx.strokeStyle = C.crack; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx0, cy0);
    ctx.lineTo(cx0 + 12, cy0 + 6); ctx.lineTo(cx0 + 20, cy0 + 3); ctx.lineTo(cx0 + 30, cy0 + 11);
    ctx.moveTo(cx0 + 12, cy0 + 6); ctx.lineTo(cx0 + 16, cy0 + 16);
    ctx.stroke();
  }
  const onPath = t === '.' && (PATH_TILES[state.mapIndex] || []).includes(x + ',' + y);
  if (onPath) drawStonePath(ctx, x, y);
  if (t === 'F') drawPines(ctx, x, y);
  if (t === 'H') drawHill(ctx, x, y);
  if (t === '~') drawWater(ctx, x, y, timeMs);
  if (t === '=') drawBridge(ctx, x, y);
  if (t === '#') drawRuinWall(ctx, x, y);
  if (t === 'B') drawBeacon(ctx, x, y, timeMs);
  ctx.strokeStyle = 'rgba(6,10,16,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 0.75, py + 0.75, TILE - 1.5, TILE - 1.5);
}

// Worn slabs with gaps, edge stones and cracks: the road the Hollow climb.
function drawStonePath(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = 'rgba(38,34,26,0.55)';
  ctx.fillRect(px, py + 13, TILE, TILE - 26);
  for (let i = 0; i < 3; i++) {
    const sx = px + 3 + i * 24, sy = py + 16 + hash(x + i, y, 70) * 5;
    ctx.fillStyle = i % 2 ? C.path : C.pathLight;
    ctx.beginPath();
    ctx.roundRect(sx, sy, 21, TILE - 34, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(sx + 2, sy + 2, 17, 4);
    ctx.strokeStyle = 'rgba(20,16,10,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + 4 + hash(x, y, 71 + i) * 10, sy + 8);
    ctx.lineTo(sx + 8 + hash(x, y, 74 + i) * 8, sy + 20);
    ctx.stroke();
  }
  ctx.fillStyle = C.pebble;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(px + 6 + hash(x, y, 78 + i) * 60, py + (i % 2 ? 9 : TILE - 9), 2.6, 0, 7);
    ctx.fill();
  }
}

function drawPines(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  // Underbrush mounds first, then a cluster: one tall pine, two companions
  // and a sapling, each with trunk, shadow and three canopy tiers lit on
  // the beacon side.
  ctx.fillStyle = 'rgba(10,26,17,0.65)';
  for (const [ox, oy, r] of [[18, 62, 17], [52, 64, 19], [36, 68, 15]]) {
    ctx.beginPath(); ctx.ellipse(px + ox, py + oy, r, 7, 0, 0, 7); ctx.fill();
  }
  const trees = [[18, 52, 34], [48, 46, 44], [34, 64, 28], [60, 62, 22]];
  for (const [ox, oy, h] of trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(px + ox + 3, py + oy + 3, h * 0.4, 4.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3520';
    ctx.fillRect(px + ox - 2.5, py + oy - 5, 5, 10);
    ctx.fillStyle = '#63482a';
    ctx.fillRect(px + ox - 2.5, py + oy - 5, 2, 10);
    for (let tier = 0; tier < 3; tier++) {
      const ty = oy - tier * h * 0.27, tw = h * (0.46 - tier * 0.11), th = h * 0.42;
      ctx.fillStyle = tier === 2 ? C.pine : C.pineDark;
      ctx.beginPath();
      ctx.moveTo(px + ox, py + ty - th);
      ctx.lineTo(px + ox - tw, py + ty);
      ctx.quadraticCurveTo(px + ox, py + ty - th * 0.22, px + ox + tw, py + ty);
      ctx.closePath(); ctx.fill();
      // Lit edge where beacon light catches the needles.
      ctx.fillStyle = C.pineLit;
      ctx.beginPath();
      ctx.moveTo(px + ox, py + ty - th);
      ctx.lineTo(px + ox + tw * 0.55, py + ty - th * 0.18);
      ctx.lineTo(px + ox + tw * 0.18, py + ty - th * 0.2);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawHill(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  // Twin peaks with a shaded rock face, contour lines stepping down the
  // slope, scree at the foot and a pale cap: high ground you can read.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(px + 38, py + 65, 33, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = C.hillTop;
  ctx.beginPath();
  ctx.moveTo(px + 3, py + 64); ctx.lineTo(px + 25, py + 20); ctx.lineTo(px + 45, py + 34);
  ctx.lineTo(px + 58, py + 15); ctx.lineTo(px + 70, py + 64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.hillFace;
  ctx.beginPath();
  ctx.moveTo(px + 25, py + 20); ctx.lineTo(px + 45, py + 34); ctx.lineTo(px + 40, py + 64);
  ctx.lineTo(px + 18, py + 64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.rock;
  ctx.beginPath();
  ctx.moveTo(px + 58, py + 15); ctx.lineTo(px + 70, py + 64); ctx.lineTo(px + 54, py + 64);
  ctx.lineTo(px + 50, py + 36); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 3, py + 64); ctx.lineTo(px + 25, py + 20); ctx.lineTo(px + 45, py + 34);
  ctx.lineTo(px + 58, py + 15); ctx.lineTo(px + 70, py + 64);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242,227,194,0.35)'; ctx.lineWidth = 2;
  for (const [cy, x0, x1] of [[42, 16, 62], [52, 10, 67]]) {
    ctx.beginPath();
    ctx.moveTo(px + x0, py + cy);
    ctx.quadraticCurveTo(px + 38, py + cy - 7, px + x1, py + cy);
    ctx.stroke();
  }
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.moveTo(px + 58, py + 15); ctx.lineTo(px + 65, py + 29); ctx.lineTo(px + 58, py + 25);
  ctx.lineTo(px + 51, py + 30); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px + 25, py + 20); ctx.lineTo(px + 31, py + 31); ctx.lineTo(px + 19, py + 31);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.pebble;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(px + 8 + hash(x, y, 80 + i) * 56, py + 62 + hash(y, x, 85 + i) * 6, 2.4, 0, 7);
    ctx.fill();
  }
}

function drawWater(ctx, x, y, timeMs) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = C.waterDeep;
  ctx.fillRect(px, py + TILE - 16, TILE, 16);
  ctx.strokeStyle = C.waterLine; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const drift = Math.sin(timeMs / 700 + x + y) * 3;
  for (let i = 0; i < 3; i++) {
    const wy = py + 16 + i * 19;
    ctx.strokeStyle = i === 1 ? C.foam : C.waterLine;
    ctx.globalAlpha = i === 1 ? 0.55 : 0.9;
    ctx.beginPath();
    ctx.moveTo(px + 8 + drift, wy);
    ctx.quadraticCurveTo(px + 24 + drift, wy - 6, px + 38 + drift, wy);
    ctx.quadraticCurveTo(px + 50 + drift, wy + 5, px + 64 + drift, wy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Reeds at the bank.
  ctx.strokeStyle = C.grassLit; ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    const rx = px + 6 + hash(x, y, 90 + i) * 8 + (i === 2 ? 52 : 0);
    ctx.beginPath();
    ctx.moveTo(rx, py + TILE - 2);
    ctx.quadraticCurveTo(rx + 2, py + TILE - 16, rx + 5, py + TILE - 24 - i * 3);
    ctx.stroke();
  }
}

function drawBridge(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = C.water; tileRect(ctx, x, y);
  ctx.strokeStyle = C.foam; ctx.globalAlpha = 0.5; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(px + 4, py + 6); ctx.lineTo(px + TILE - 6, py + 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 6, py + TILE - 6); ctx.lineTo(px + TILE - 4, py + TILE - 6); ctx.stroke();
  ctx.globalAlpha = 1;
  // Plank deck with gaps, lit top edge, posts and rope rails.
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? C.bridge : C.bridgeLit;
    ctx.fillRect(px + 2 + i * 18, py + 11, 15, TILE - 22);
  }
  ctx.fillStyle = C.bridgeDark;
  ctx.fillRect(px, py + 9, TILE, 5); ctx.fillRect(px, py + TILE - 14, TILE, 5);
  ctx.fillStyle = '#2e2113';
  for (const postX of [5, 34, 63]) {
    ctx.fillRect(px + postX, py + 2, 6, 12);
    ctx.fillRect(px + postX, py + TILE - 14, 6, 12);
  }
  ctx.strokeStyle = '#c9b183'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(px + 8, py + 5); ctx.quadraticCurveTo(px + 36, py + 12, px + 66, py + 5);
  ctx.moveTo(px + 8, py + TILE - 9); ctx.quadraticCurveTo(px + 36, py + TILE - 16, px + 66, py + TILE - 9);
  ctx.stroke();
}

function drawRuinWall(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(px + 38, py + 67, 34, 6, 0, 0, 7); ctx.fill();
  // Stacked stone blocks, courses offset, each block shaded on its own,
  // broken top, moss in the joints, rubble at the foot.
  const broken = hash(x, y, 95);
  for (let row = 0; row < 4; row++) {
    const by = py + 14 + row * 13;
    const offset = row % 2 ? -11 : 0;
    for (let col = 0; col < 4; col++) {
      const bx = px + 4 + offset + col * 22;
      if (bx < px + 2 || bx + 20 > px + TILE - 2) continue;
      if (row === 0 && col === (broken > 0.5 ? 0 : 3)) continue; // fallen corner
      ctx.fillStyle = (row + col) % 3 === 0 ? C.wallLit : C.wall;
      ctx.fillRect(bx, by, 20, 11);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fillRect(bx, by, 20, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(bx, by + 8, 20, 3);
    }
  }
  ctx.fillStyle = C.wallLit;
  ctx.fillRect(px + (broken > 0.5 ? 30 : 8), py + 5, 20, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(px + (broken > 0.5 ? 30 : 8), py + 5, 20, 3);
  ctx.fillStyle = C.moss;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(px + 10 + hash(x, y, 96 + i) * 52, py + 24 + hash(y, x, 100 + i) * 38,
      5 + hash(x, y, 104 + i) * 5, 3, 0, 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10,10,14,0.6)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(px + 22 + broken * 20, py + 16);
  ctx.lineTo(px + 28 + broken * 20, py + 34);
  ctx.lineTo(px + 24 + broken * 20, py + 50);
  ctx.stroke();
  ctx.fillStyle = C.rock;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(px + 8 + hash(x, y, 108 + i) * 56, py + 66 + hash(y, x, 112 + i) * 4, 5, 3.4, 0, 0, 7);
    ctx.fill();
  }
}

function drawBeacon(ctx, x, y, timeMs) {
  const px = x * TILE, py = y * TILE;
  // The one deliberate glow: the beacon flame is the point of the whole game.
  const flicker = 1 + Math.sin(timeMs / 160) * 0.12;
  const glow = ctx.createRadialGradient(px + 36, py + 14, 4, px + 36, py + 14, 66);
  glow.addColorStop(0, 'rgba(255,154,31,0.6)');
  glow.addColorStop(0.5, 'rgba(255,122,38,0.22)');
  glow.addColorStop(1, 'rgba(255,122,38,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 30, py - 52, TILE + 60, TILE + 66);
  // Stone steps up to the tower foot.
  ctx.fillStyle = '#6e675c';
  ctx.fillRect(px + 8, py + 64, 56, 7);
  ctx.fillStyle = '#5a5348';
  ctx.fillRect(px + 13, py + 57, 46, 7);
  // Tapered tower with stone courses and a lit right face.
  ctx.fillStyle = '#5a5148';
  ctx.beginPath();
  ctx.moveTo(px + 16, py + 62); ctx.lineTo(px + 23, py + 22); ctx.lineTo(px + 49, py + 22);
  ctx.lineTo(px + 56, py + 62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#776c5c';
  ctx.beginPath();
  ctx.moveTo(px + 38, py + 22); ctx.lineTo(px + 49, py + 22); ctx.lineTo(px + 56, py + 62);
  ctx.lineTo(px + 40, py + 62); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.45)'; ctx.lineWidth = 2;
  for (const cy of [34, 45, 54]) {
    ctx.beginPath(); ctx.moveTo(px + 20, py + cy); ctx.lineTo(px + 53, py + cy); ctx.stroke();
  }
  // Ember banner with a bell mark, hanging from the platform.
  ctx.fillStyle = C.emberDeep;
  ctx.beginPath();
  ctx.moveTo(px + 46, py + 26); ctx.lineTo(px + 58, py + 26); ctx.lineTo(px + 58, py + 46);
  ctx.lineTo(px + 52, py + 41); ctx.lineTo(px + 46, py + 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd28a';
  ctx.beginPath(); ctx.arc(px + 52, py + 34, 3.4, 0, 7); ctx.fill();
  ctx.fillRect(px + 50.6, py + 36.5, 2.8, 3);
  // Brazier bowl and arched door with warm light inside.
  ctx.fillStyle = '#3c362e';
  ctx.fillRect(px + 19, py + 16, 34, 8);
  ctx.fillStyle = '#241a0e';
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 62); ctx.lineTo(px + 30, py + 48);
  ctx.quadraticCurveTo(px + 36, py + 41, px + 42, py + 48);
  ctx.lineTo(px + 42, py + 62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,154,31,0.85)';
  ctx.fillRect(px + 34.5, py + 50, 3, 7);
  // Layered flame with sparks.
  ctx.fillStyle = C.emberDeep;
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 16 - 34 * flicker);
  ctx.quadraticCurveTo(px + 55, py + 2, px + 47, py + 16);
  ctx.quadraticCurveTo(px + 36, py + 23, px + 25, py + 16);
  ctx.quadraticCurveTo(px + 17, py + 2, px + 36, py + 16 - 34 * flicker);
  ctx.fill();
  ctx.fillStyle = C.ember;
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 16 - 25 * flicker);
  ctx.quadraticCurveTo(px + 48, py + 6, px + 43, py + 16);
  ctx.quadraticCurveTo(px + 36, py + 21, px + 29, py + 16);
  ctx.quadraticCurveTo(px + 24, py + 6, px + 36, py + 16 - 25 * flicker);
  ctx.fill();
  ctx.fillStyle = '#ffd28a';
  ctx.beginPath(); ctx.arc(px + 36, py + 13, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffb26b';
  for (const [sx, sy, sr] of [[20, -14, 2.4], [52, -20, 2.8], [58, -4, 2], [14, 2, 1.8]]) {
    ctx.beginPath(); ctx.arc(px + sx, py + sy, sr, 0, 7); ctx.fill();
  }
}

function drawOverlays(ctx, state) {
  // Translucent fills with thick edges: terrain and checkerboard stay
  // visible underneath, the colour coding reads from the border.
  const paint = (tiles, fill, edge, inset = 3) => {
    for (const t of tiles) {
      ctx.fillStyle = fill; tileRect(ctx, t.x, t.y, inset);
      ctx.strokeStyle = edge; ctx.lineWidth = 5;
      ctx.strokeRect(t.x * TILE + inset + 2, t.y * TILE + inset + 2, TILE - inset * 2 - 4, TILE - inset * 2 - 4);
    }
  };
  if (state.moveTiles) paint([...state.moveTiles.values()], C.move, C.moveEdge, 2.5);
  // Range painted after movement so red stays readable where the two overlap.
  if (state.rangeTiles) paint(state.rangeTiles, C.range, C.rangeEdge, 8);
  if (state.blastTiles) paint(state.blastTiles, C.blast, C.blastEdge, 2);
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const p of state.pathPreview.slice(1)) {
      ctx.beginPath();
      ctx.arc(p.x * TILE + 36, p.y * TILE + 36, 6, 0, 7);
      ctx.fill();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}

// Dashed arc from a ranged keeper to the previewed target, with a reticle
// on the target tile: the shot reads before it is loosed. Melee previews
// get the reticle only, no arc across one tile.
function drawTrajectory(ctx, state, timeMs) {
  if (!state.preview || state.previewTargetId == null) return;
  const target = state.units.find((u) => u.id === state.previewTargetId && u.alive);
  const attacker = state.units.find((u) => u.id === state.currentId && u.alive);
  if (!target || !attacker || target.id === attacker.id) return;
  const tx = target.drawX * TILE + 36, ty = target.drawY * TILE + 34;
  const distTiles = Math.abs(target.x - attacker.x) + Math.abs(target.y - attacker.y);
  if (distTiles > 1) {
    const ax = attacker.drawX * TILE + 36, ay = attacker.drawY * TILE + 22;
    const mx = (ax + tx) / 2, my = Math.min(ay, ty) - 34 - distTiles * 9;
    for (const [color, width, dash] of [['rgba(10,8,5,0.75)', 7, []], [C.ember, 4, [9, 7]], ['#ffd28a', 1.8, [9, 7]]]) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
      ctx.setLineDash(dash);
      ctx.lineDashOffset = state.reducedMotion ? 0 : -timeMs / 40;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(mx, my, tx, ty - 8);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Arrowhead at the target end of the arc.
    const angle = Math.atan2(ty - 8 - my, tx - mx);
    ctx.fillStyle = '#ffd28a';
    ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(angle) * 4, ty - 8 + Math.sin(angle) * 4);
    ctx.lineTo(tx + Math.cos(angle + 2.5) * 15, ty - 8 + Math.sin(angle + 2.5) * 15);
    ctx.lineTo(tx + Math.cos(angle - 2.5) * 15, ty - 8 + Math.sin(angle - 2.5) * 15);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Reticle: corner brackets plus a ring around the target.
  const px = target.drawX * TILE, py = target.drawY * TILE;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  const L = 17, o = 5;
  for (const [cx, cy, dx, dy] of [[px + o, py + o, 1, 1], [px + TILE - o, py + o, -1, 1], [px + o, py + TILE - o, 1, -1], [px + TILE - o, py + TILE - o, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
    ctx.stroke();
  }
  ctx.strokeStyle = C.hurt; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(tx, ty, 24, 0, 7); ctx.stroke();
}

// Forecast tag beside the target: the preview damage as a floating pill,
// red and labelled when the strike is lethal, green for a mend.
function drawForecastTag(ctx, state) {
  if (!state.preview || state.previewTargetId == null) return;
  const target = state.units.find((u) => u.id === state.previewTargetId && u.alive);
  if (!target) return;
  const p = state.preview;
  const label = p.heal ? '+' + p.dmg : '-' + p.dmg + (p.lethal ? ' LETHAL' : '');
  ctx.font = 'bold 17px "Segoe UI", sans-serif';
  const w = ctx.measureText(label).width + 18;
  const x = Math.min(target.drawX * TILE + 44, BOARD_W * TILE - w - 4);
  const y = target.drawY * TILE - 26;
  ctx.fillStyle = p.heal ? '#1e4626' : p.lethal ? C.hurt : '#241a0e';
  ctx.strokeStyle = p.heal ? C.good : p.lethal ? '#ffffff' : C.ember;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, 26, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + 14);
}

function drawCursor(ctx, state) {
  if (!state.cursor || state.screen !== 'battle') return;
  const px = state.cursor.x * TILE, py = state.cursor.y * TILE;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  const L = 16, o = 3;
  for (const [cx, cy, dx, dy] of [[px + o, py + o, 1, 1], [px + TILE - o, py + o, -1, 1], [px + o, py + TILE - o, 1, -1], [px + TILE - o, py + TILE - o, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
    ctx.stroke();
  }
}

// ---- Units: one silhouette per kind, readable at contact-sheet size ----

// Silhouettes are deliberately oversized: keepers at 1.3x, the Brute and
// Captain near 1.4x a tile, weapons and headgear far past realistic scale,
// so every class reads at contact-sheet size.
function unitScale(u) {
  if (u.kind === 'captain') return 1.84;
  if (u.kind === 'brute') return 1.52;
  if (u.kind === 'rider') return 1.34;
  return 1.42;
}

function drawUnit(ctx, state, u, timeMs) {
  const cx = u.drawX * TILE + 36;
  const baseY = u.drawY * TILE + 67;
  const bob = state.reducedMotion ? 0 : Math.sin(timeMs / 420 + u.id * 1.7) * 1.6;
  const scale = unitScale(u);
  const isCurrent = state.currentId === u.id && state.screen === 'battle';
  const isTarget = state.previewTargetId === u.id;

  // Ground shadow and selection rings. The current keeper's ring pulses
  // (frozen mid-pulse in staged shots, still under reduced motion).
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(cx + 3, baseY + 3, 27 * scale, 7.5, 0, 0, 7); ctx.fill();
  if (isCurrent) {
    const pulse = state.reducedMotion ? 0 : Math.sin(timeMs / 300 + 3.6) * 3.2;
    // White outer ring so the acting keeper is found at thumbnail size.
    ring(ctx, cx, baseY + 2, 40 + pulse * 1.6, 'rgba(255,255,255,0.9)', 3);
    ring(ctx, cx, baseY + 2, 34 + pulse, C.ember, 5.5);
  }
  if (isTarget) {
    ring(ctx, cx, baseY + 2, 39, 'rgba(255,255,255,0.9)', 3);
    ring(ctx, cx, baseY + 2, 34, C.hurt, 5.5);
  }
  if (u.side === 'watch') ring(ctx, cx, baseY + 2, 27, 'rgba(255,122,38,0.7)', 3);
  else ring(ctx, cx, baseY + 2, 27, 'rgba(233,226,207,0.6)', 3);

  ctx.save();
  ctx.translate(cx, baseY + bob);
  ctx.scale(scale, scale);
  if (u.flash > 0) { ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(timeMs / 45)); }
  drawBody(ctx, u);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawBadges(ctx, state, u) {
  const cx = u.drawX * TILE + 36;
  // HP bars float above the head, clear of the face and headgear.
  const lift = u.kind === 'captain' ? -60 : u.kind === 'brute' ? -38 : u.kind === 'rider' ? -32 : -17;
  const topY = u.drawY * TILE + lift;
  drawHpBar(ctx, u, cx, topY);
  drawStatusIcons(ctx, u, cx, topY);
  if (u.side === 'hollow') drawIntentBadge(ctx, state, u, cx, topY);
}

function ring(ctx, cx, cy, r, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.34, 0, 0, 7); ctx.stroke();
}

// One cloak colour per keeper class (v3), so the five keepers tell apart
// by colour as well as silhouette when the cover is shrunk small. Ember
// trim, hood and ring still mark them all as the watch.
const CLASS_CLOAK = {
  warden: ['#c7500d', '#ff7a26'],
  longbow: ['#3f6b35', '#5c9448'],
  pyrekeeper: ['#6e2f4f', '#9c4470'],
  mender: ['#1f6b6b', '#2f9494'],
  rider: ['#8a4a1d', '#c97a35'],
};

function drawBody(ctx, u) {
  const watch = u.side === 'watch';
  const [classDeep, classCloth] = CLASS_CLOAK[u.kind] || [C.emberDeep, C.ember];
  const cloak = watch ? classDeep : u.kind === 'shade' ? '#232c3a' : C.boneShade;
  const cloth = watch ? classCloth : u.kind === 'shade' ? '#3d4a5f' : C.bone;
  const skin = watch ? '#f0c297' : '#ddd3ba';

  if (u.kind === 'rider') return drawRider(ctx, cloak, cloth, skin);
  if (u.kind === 'brute') return drawBrute(ctx, u, '#6e6250', '#a89a7d');
  if (u.kind === 'captain') return drawBrute(ctx, u, cloak, cloth);

  // Cloak body: a bold trapezoid, wide at the hem, with fold shading, a
  // tattered or trimmed hem and a warm rim of beacon light down one side.
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-20, 0); ctx.lineTo(-13, -34); ctx.lineTo(13, -34); ctx.lineTo(20, 0);
  if (!watch) { ctx.lineTo(13, -4); ctx.lineTo(6, 0); ctx.lineTo(-2, -5); ctx.lineTo(-10, 0); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-13, -34); ctx.lineTo(13, -34); ctx.lineTo(15, -8); ctx.lineTo(-15, -8);
  ctx.closePath(); ctx.fill();
  // Shaded left half and fold lines, so the cloth has volume.
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.beginPath();
  ctx.moveTo(-13, -34); ctx.lineTo(-3, -34); ctx.lineTo(-6, -8); ctx.lineTo(-15, -8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.4)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const fx of [-9, 1, 10]) {
    ctx.beginPath();
    ctx.moveTo(fx, -30);
    ctx.quadraticCurveTo(fx + 2, -18, fx + (fx < 0 ? -3 : 3), -3);
    ctx.stroke();
  }
  ctx.strokeStyle = C.rim; ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(13, -33);
  ctx.quadraticCurveTo(18, -18, 19.5, -2);
  ctx.stroke();
  // Sleeves and hands at the sides (weapon arms draw over these).
  ctx.strokeStyle = cloak; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-12, -29); ctx.lineTo(-19, -13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12, -29); ctx.lineTo(19, -14); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(-19, -11, 3.6, 0, 7); ctx.arc(19, -12, 3.6, 0, 7); ctx.fill();
  // Belt with a brass buckle, hem trim for the watch.
  ctx.fillStyle = C.ink; ctx.fillRect(-14, -17, 28, 5.5);
  ctx.fillStyle = '#c9a227'; ctx.fillRect(-3, -16.5, 6, 4.5);
  if (watch) {
    ctx.strokeStyle = '#ffd28a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-18, -3.5); ctx.lineTo(18, -3.5); ctx.stroke();
  }
  // Hood behind the head, then a big readable face
  if (watch) {
    ctx.fillStyle = cloak;
    ctx.beginPath(); ctx.arc(0, -43, 14.5, 0, 7); ctx.fill();
    ctx.strokeStyle = C.rim; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -43, 14, -0.9, 0.7); ctx.stroke();
  }
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -42, 11, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath(); ctx.arc(-4, -40, 8.5, 0.6, 2.4); ctx.lineTo(-4, -40); ctx.closePath(); ctx.fill();
  if (watch) {
    // Eyes with whites, brows, nose, a set mouth, wind-reddened cheeks.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-4.2, -43, 2.7, 3.1, 0, 0, 7); ctx.ellipse(4.2, -43, 2.7, 3.1, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#241a0e';
    ctx.beginPath(); ctx.arc(-4.2, -42.6, 1.6, 0, 7); ctx.arc(4.2, -42.6, 1.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(-7, -47.5); ctx.lineTo(-1.6, -46.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -47.5); ctx.lineTo(1.6, -46.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(122,74,42,0.8)'; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(0, -41); ctx.lineTo(-1, -37.5); ctx.stroke();
    ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-3, -34.5); ctx.quadraticCurveTo(0, -33.4, 3, -34.5); ctx.stroke();
    ctx.fillStyle = 'rgba(226,100,60,0.35)';
    ctx.beginPath(); ctx.arc(-7.5, -37, 2.6, 0, 7); ctx.arc(7.5, -37, 2.6, 0, 7); ctx.fill();
  } else {
    // Hollow eyes glow in the fog: ember for husks and spitters, pale
    // blue for the shade. A stitched grin of teeth under them.
    const eyeGlow = u.kind === 'shade' ? '#9fd8ff' : '#ffb26b';
    ctx.fillStyle = 'rgba(20,16,10,0.85)';
    ctx.beginPath(); ctx.arc(-4.4, -43, 3.6, 0, 7); ctx.arc(4.4, -43, 3.6, 0, 7); ctx.fill();
    ctx.fillStyle = eyeGlow;
    ctx.beginPath(); ctx.arc(-4.4, -43, 2, 0, 7); ctx.arc(4.4, -43, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#f4eedd';
    for (let i = 0; i < 4; i++) ctx.fillRect(-5.4 + i * 2.9, -35.5, 2.2, 3.4);
    ctx.strokeStyle = 'rgba(20,16,10,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-6.5, -35.5); ctx.lineTo(6.5, -35.5); ctx.stroke();
  }
  drawHeadgear(ctx, u, cloak);
  drawWeapon(ctx, u);
}

// One unmistakable head shape per keeper class.
function drawHeadgear(ctx, u, cloak) {
  if (u.kind === 'warden') {
    // Steel helm with a tall ember crest
    ctx.fillStyle = '#9aa5b5';
    ctx.beginPath(); ctx.arc(0, -44, 12.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-12.5, -46, 25, 4);
    ctx.fillStyle = C.ember;
    ctx.beginPath();
    ctx.moveTo(-3, -55); ctx.lineTo(0, -68); ctx.lineTo(3, -55); ctx.lineTo(3, -50); ctx.lineTo(-3, -50);
    ctx.closePath(); ctx.fill();
  } else if (u.kind === 'longbow') {
    // Pointed hood and one long feather
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-13, -46); ctx.quadraticCurveTo(-6, -62, 10, -64);
    ctx.quadraticCurveTo(2, -54, 12, -48); ctx.lineTo(12, -42); ctx.lineTo(-13, -42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd28a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8, -58); ctx.quadraticCurveTo(18, -70, 26, -72); ctx.stroke();
  } else if (u.kind === 'pyrekeeper') {
    // Tall pointed hat, bent at the tip
    ctx.fillStyle = '#3a2410';
    ctx.beginPath();
    ctx.moveTo(-14, -48); ctx.lineTo(-2, -82); ctx.quadraticCurveTo(8, -76, 14, -66);
    ctx.lineTo(10, -48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.emberDeep;
    ctx.beginPath(); ctx.ellipse(0, -48, 16, 4.5, 0, 0, 7); ctx.fill();
  } else if (u.kind === 'mender') {
    // Gold circlet and a topknot
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -45, 11.5, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#4a3520';
    ctx.beginPath(); ctx.arc(0, -56, 6, 0, 7); ctx.fill();
  }
}

function drawWeapon(ctx, u) {
  ctx.lineCap = 'round';
  if (u.kind === 'warden') {
    // Spear towering past the tile above, ember pennant, tower shield
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(19, 2); ctx.lineTo(19, -80); ctx.stroke();
    ctx.fillStyle = '#d9dee6';
    ctx.beginPath(); ctx.moveTo(19, -99); ctx.lineTo(12, -78); ctx.lineTo(26, -78); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.moveTo(19, -76); ctx.lineTo(0, -68); ctx.lineTo(19, -59); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a5148';
    ctx.beginPath(); ctx.arc(-20, -22, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-20, -22, 15.5, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(217,222,230,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-20, -22, 11, 0, 7); ctx.stroke();
    // Flame emblem at the shield boss: the beacon the Warden guards.
    ctx.fillStyle = C.ember;
    ctx.beginPath();
    ctx.moveTo(-20, -32);
    ctx.quadraticCurveTo(-12, -24, -15, -17);
    ctx.quadraticCurveTo(-17, -12, -20, -12);
    ctx.quadraticCurveTo(-23, -12, -25, -17);
    ctx.quadraticCurveTo(-28, -24, -20, -32);
    ctx.fill();
    ctx.fillStyle = '#ffd28a';
    ctx.beginPath(); ctx.arc(-20, -18.5, 3, 0, 7); ctx.fill();
  } else if (u.kind === 'longbow') {
    // Quiver of signal arrows over the shoulder, fletching up.
    ctx.fillStyle = '#54391f';
    ctx.save();
    ctx.translate(-15, -30); ctx.rotate(0.5);
    ctx.fillRect(-4.5, -16, 9, 30);
    ctx.restore();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 2.2;
    for (const qx of [-22, -18, -14]) {
      ctx.beginPath(); ctx.moveTo(qx + 4, -36); ctx.lineTo(qx, -50); ctx.stroke();
      ctx.fillStyle = C.ember;
      ctx.beginPath();
      ctx.moveTo(qx, -54); ctx.lineTo(qx - 4, -46); ctx.lineTo(qx + 3, -47);
      ctx.closePath(); ctx.fill();
    }
    // Bow as tall as the tile is wide, arrow drawn to the cheek
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(13, -34, 35, -1.3, 1.3); ctx.stroke();
    ctx.strokeStyle = '#f2e3c2'; ctx.lineWidth = 2.5;
    const top = [13 + 35 * Math.cos(-1.3), -34 + 35 * Math.sin(-1.3)];
    const bot = [13 + 35 * Math.cos(1.3), -34 + 35 * Math.sin(1.3)];
    ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(-4, -34); ctx.lineTo(bot[0], bot[1]); ctx.stroke();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-8, -34); ctx.lineTo(42, -34); ctx.stroke();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.moveTo(54, -34); ctx.lineTo(41, -41); ctx.lineTo(41, -27); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, -34); ctx.lineTo(-17, -40); ctx.lineTo(-15, -34); ctx.lineTo(-17, -28); ctx.closePath(); ctx.fill();
  } else if (u.kind === 'pyrekeeper') {
    // Staff crowned with a flame taller than the keeper's head
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(16, 2); ctx.lineTo(20, -56); ctx.stroke();
    ctx.fillStyle = C.emberDeep;
    ctx.beginPath();
    ctx.moveTo(21, -98);
    ctx.quadraticCurveTo(38, -76, 33, -60);
    ctx.quadraticCurveTo(29, -48, 21, -48);
    ctx.quadraticCurveTo(12, -48, 9, -60);
    ctx.quadraticCurveTo(6, -78, 21, -98);
    ctx.fill();
    ctx.fillStyle = C.ember;
    ctx.beginPath();
    ctx.moveTo(21, -86);
    ctx.quadraticCurveTo(31, -70, 27, -59);
    ctx.quadraticCurveTo(24, -51, 21, -51);
    ctx.quadraticCurveTo(15, -51, 14, -60);
    ctx.quadraticCurveTo(13, -72, 21, -86);
    ctx.fill();
    ctx.fillStyle = '#ffd28a';
    ctx.beginPath(); ctx.arc(21, -62, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb26b';
    for (const [sx, sy] of [[6, -84], [36, -88], [40, -70]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 7); ctx.fill();
    }
  } else if (u.kind === 'mender') {
    // Staff with a cross big enough to read as a sign, not a stick
    ctx.strokeStyle = '#6b5322'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(17, 2); ctx.lineTo(17, -58); ctx.stroke();
    ctx.fillStyle = '#57b368';
    ctx.fillRect(12, -90, 10, 36); ctx.fillRect(1, -80, 32, 10);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.strokeRect(12, -90, 10, 36); ctx.strokeRect(1, -80, 32, 10);
    // Satchel
    ctx.fillStyle = '#f2e3c2'; ctx.fillRect(-22, -20, 16, 16);
    ctx.strokeStyle = C.ink; ctx.strokeRect(-22, -20, 16, 16);
    ctx.fillStyle = C.hurt; ctx.fillRect(-16.5, -17, 5, 10); ctx.fillRect(-19, -14.5, 10, 5);
  } else if (u.kind === 'husk') {
    // Long claw arms and rib lines: a husk, not a snowman
    ctx.strokeStyle = C.bone; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-12, -28); ctx.lineTo(-28, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, -28); ctx.lineTo(28, -12); ctx.stroke();
    ctx.fillStyle = '#f4eedd';
    for (const sx of [-28, 28]) for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 6, -8); ctx.lineTo(sx + i * 6 - 3, 4); ctx.lineTo(sx + i * 6 + 4, -7);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,16,10,0.55)'; ctx.lineWidth = 3;
    for (const ry of [-27, -21, -15, -9]) {
      ctx.beginPath(); ctx.moveTo(-10, ry); ctx.quadraticCurveTo(0, ry + 5, 10, ry); ctx.stroke();
    }
    // Spine knobs down the middle of the ribs.
    ctx.fillStyle = '#f4eedd';
    for (const ry of [-28, -22, -16, -10]) {
      ctx.beginPath(); ctx.arc(0, ry, 2.2, 0, 7); ctx.fill();
    }
  } else if (u.kind === 'spitter') {
    // Swollen fog sac on the back and a throat sac under the jaw, both
    // veined and bubbling: this thing is about to spit.
    ctx.fillStyle = '#7ac74f';
    ctx.beginPath(); ctx.arc(-17, -36, 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#a5dd8a';
    ctx.beginPath(); ctx.arc(-22, -42, 6.5, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(61,107,40,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-28, -28); ctx.quadraticCurveTo(-17, -36, -8, -44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-30, -40); ctx.quadraticCurveTo(-18, -40, -6, -32); ctx.stroke();
    ctx.fillStyle = '#8fd45e';
    ctx.beginPath(); ctx.ellipse(3, -29, 10, 8.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c4efa8';
    for (const [bx, by, br] of [[-1, -32, 2.6], [6, -27, 2], [2, -24, 1.7]]) {
      ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#3d6b28';
    ctx.beginPath(); ctx.arc(9, -36, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7ac74f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(9, -30); ctx.lineTo(9, -19); ctx.stroke();
    ctx.fillStyle = '#a5dd8a';
    ctx.beginPath(); ctx.arc(9, -16, 3, 0, 7); ctx.fill();
  } else if (u.kind === 'shade') {
    // Deep tattered hood: pointed crown, torn points at the shoulders,
    // twin fog knives held wide.
    ctx.fillStyle = '#2c3442';
    ctx.beginPath();
    ctx.moveTo(-16, -34);
    ctx.quadraticCurveTo(-17, -54, -6, -60);
    ctx.lineTo(2, -68); ctx.lineTo(7, -59);
    ctx.quadraticCurveTo(17, -54, 16, -34);
    ctx.lineTo(11, -40); ctx.lineTo(6, -33); ctx.lineTo(0, -40);
    ctx.lineTo(-6, -33); ctx.lineTo(-11, -40);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(159,216,255,0.55)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -45, 13.5, -0.8, 0.9); ctx.stroke();
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath(); ctx.arc(-4.4, -43, 2.4, 0, 7); ctx.arc(4.4, -43, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(-32, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -20); ctx.lineTo(32, -6); ctx.stroke();
  }
}

function drawRider(ctx, cloak, cloth, skin) {
  // Horse first and big: barrel body, arched neck, head, four legs, tail.
  // The rider sits small on top; the horse is the silhouette.
  ctx.fillStyle = '#3a2812';
  ctx.beginPath();
  ctx.moveTo(-27, -32); ctx.quadraticCurveTo(-42, -20, -40, -2);
  ctx.lineTo(-33, -8); ctx.lineTo(-34, -1); ctx.lineTo(-27, -9);
  ctx.closePath(); ctx.fill();
  // Four legs, far pair darker, hooves and fetlocks.
  ctx.fillStyle = '#54391f';
  ctx.fillRect(-24, -15, 7, 16); ctx.fillRect(13, -14, 7, 15);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(-13, -14, 7, 15); ctx.fillRect(23, -15, 7, 16);
  ctx.fillStyle = '#241a0e';
  for (const hx of [-24, -13, 13, 23]) ctx.fillRect(hx - 0.5, -2.5, 8, 3.5);
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath(); ctx.ellipse(0, -21, 30, 14.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,178,107,0.35)';
  ctx.beginPath(); ctx.ellipse(2, -30, 24, 6, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath();
  ctx.moveTo(17, -30); ctx.lineTo(33, -52); ctx.lineTo(46, -45); ctx.lineTo(44, -36); ctx.lineTo(30, -22);
  ctx.closePath(); ctx.fill();
  // Mane in strands, ear, eye, nostril, bridle strap.
  ctx.fillStyle = '#3a2812';
  ctx.beginPath();
  ctx.moveTo(19, -32); ctx.lineTo(33, -54); ctx.lineTo(37, -50); ctx.lineTo(26, -28);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#54391f'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (const [mx0, my0] of [[24, -40], [28, -46], [21, -34]]) {
    ctx.beginPath(); ctx.moveTo(mx0, my0); ctx.quadraticCurveTo(mx0 - 3, my0 + 7, mx0 - 1, my0 + 13); ctx.stroke();
  }
  ctx.fillStyle = '#3a2812';
  ctx.beginPath(); ctx.moveTo(34, -52); ctx.lineTo(36, -61); ctx.lineTo(41, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#14100a';
  ctx.beginPath(); ctx.arc(39, -46, 2.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(43.5, -39, 1.8, 0, 7); ctx.fill();
  ctx.strokeStyle = C.emberDeep; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(34, -50); ctx.lineTo(43, -38); ctx.stroke();
  // Ember saddle blanket with trim and girth strap, then the rider
  ctx.fillStyle = C.emberDeep;
  ctx.fillRect(-13, -36, 24, 13);
  ctx.strokeStyle = '#ffd28a'; ctx.lineWidth = 2;
  ctx.strokeRect(-11.5, -34.5, 21, 10);
  ctx.fillStyle = '#3a2812';
  ctx.fillRect(-2, -36, 4.5, 24);
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-9, -32); ctx.lineTo(-7, -54); ctx.lineTo(8, -54); ctx.lineTo(10, -32);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -61, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#241a0e';
  ctx.beginPath(); ctx.arc(-3.4, -60, 1.5, 0, 7); ctx.arc(3.4, -60, 1.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-2.4, -55.5); ctx.lineTo(2.4, -55.5); ctx.stroke();
  // Plumed helm
  ctx.fillStyle = '#9aa5b5';
  ctx.beginPath(); ctx.arc(0, -63, 10.5, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = C.ember; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -72); ctx.quadraticCurveTo(-14, -78, -22, -72); ctx.stroke();
  // Couched lance with pennant
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(-18, -42); ctx.lineTo(38, -57); ctx.stroke();
  ctx.fillStyle = '#d9dee6';
  ctx.beginPath(); ctx.moveTo(52, -60); ctx.lineTo(37, -63); ctx.lineTo(39, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.ember;
  ctx.beginPath(); ctx.moveTo(34, -56); ctx.lineTo(18, -47); ctx.lineTo(32, -47); ctx.closePath(); ctx.fill();
}

function drawBrute(ctx, u, cloak, cloth) {
  const captain = u.kind === 'captain';
  if (captain) {
    // Blood-red cape flaring wider than the body, gold hem: boss mass that
    // separates the Captain from every pale Husk around him.
    ctx.fillStyle = '#8a1f1f';
    ctx.beginPath();
    ctx.moveTo(-32, 2); ctx.lineTo(-22, -44); ctx.lineTo(22, -44); ctx.lineTo(32, 2);
    ctx.lineTo(20, -3); ctx.lineTo(8, 2); ctx.lineTo(-6, -3); ctx.lineTo(-20, 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-31, 0); ctx.lineTo(-20, -5); ctx.lineTo(-6, 0);
    ctx.lineTo(8, -5); ctx.lineTo(20, -5); ctx.lineTo(31, 0);
    ctx.stroke();
  }
  // Massive shoulders and arms
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-25, 0); ctx.lineTo(-21, -41); ctx.lineTo(21, -41); ctx.lineTo(25, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-21, -41); ctx.lineTo(21, -41); ctx.lineTo(18, -14); ctx.lineTo(-18, -14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = cloth; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-20, -37); ctx.lineTo(-30, -12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, -37); ctx.lineTo(30, -14); ctx.stroke();
  // Pauldrons the size of heads
  ctx.fillStyle = captain ? '#c9b183' : C.boneShade;
  ctx.beginPath(); ctx.arc(-21, -40, 13, 0, 7); ctx.arc(21, -40, 13, 0, 7); ctx.fill();
  ctx.strokeStyle = captain ? C.emberDeep : 'rgba(20,16,10,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-21, -40, 13, 0, 7); ctx.arc(21, -40, 13, 0, 7); ctx.stroke();
  // Belt, chest strap and rib shading over the massive torso.
  ctx.fillStyle = C.ink; ctx.fillRect(-19, -17, 38, 6);
  ctx.fillStyle = '#c9a227'; ctx.fillRect(-4, -16.5, 8, 5);
  ctx.strokeStyle = 'rgba(20,16,10,0.45)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const ry of [-33, -27, -22]) {
    ctx.beginPath(); ctx.moveTo(-13, ry); ctx.quadraticCurveTo(0, ry + 5, 13, ry); ctx.stroke();
  }
  ctx.strokeStyle = C.rim; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(21, -40); ctx.quadraticCurveTo(25, -20, 24.5, -2); ctx.stroke();
  // Head: glowing eyes in dark sockets, teeth, a scar for the Brute.
  ctx.fillStyle = '#ddd3ba';
  ctx.beginPath(); ctx.arc(0, -51, 12.5, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(20,16,10,0.85)';
  ctx.beginPath(); ctx.arc(-5, -51, 4.2, 0, 7); ctx.arc(5, -51, 4.2, 0, 7); ctx.fill();
  ctx.fillStyle = captain ? '#ff7a26' : '#ffb26b';
  ctx.beginPath(); ctx.arc(-5, -51, 2.3, 0, 7); ctx.arc(5, -51, 2.3, 0, 7); ctx.fill();
  ctx.fillStyle = '#f4eedd';
  for (let i = 0; i < 4; i++) ctx.fillRect(-6 + i * 3.2, -43.5, 2.5, 3.6);
  if (!captain) {
    ctx.strokeStyle = 'rgba(122,44,8,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-11, -58); ctx.lineTo(-7, -47); ctx.stroke();
    // Nose ring.
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -44.5, 3, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  if (captain) {
    // Bone beard under the jaw
    ctx.fillStyle = C.bone;
    ctx.beginPath(); ctx.moveTo(-9, -44); ctx.lineTo(9, -44); ctx.lineTo(0, -28); ctx.closePath(); ctx.fill();
    // Crown wider than the shoulders' inner span, three tall points
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.moveTo(-19, -58); ctx.lineTo(-19, -80); ctx.lineTo(-9, -65); ctx.lineTo(0, -86);
    ctx.lineTo(9, -65); ctx.lineTo(19, -80); ctx.lineTo(19, -58);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5c10'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = C.hurt;
    ctx.beginPath(); ctx.arc(0, -62, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath(); ctx.arc(-13, -61, 2.6, 0, 7); ctx.arc(13, -61, 2.6, 0, 7); ctx.fill();
    // Cape clasp and chain across the chest.
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-17, -39); ctx.quadraticCurveTo(0, -31, 17, -39); ctx.stroke();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(0, -33.5, 4.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd28a';
    ctx.beginPath(); ctx.arc(0, -33.5, 1.9, 0, 7); ctx.fill();
    // Bellbreaker greatsword, point down, blade as wide as a shield
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(34, -38); ctx.lineTo(34, -20); ctx.stroke();
    ctx.fillStyle = '#5a5148'; ctx.fillRect(23, -22, 22, 6);
    ctx.fillStyle = '#d9dee6';
    ctx.beginPath();
    ctx.moveTo(26, -16); ctx.lineTo(42, -16); ctx.lineTo(38, 6); ctx.lineTo(34, 12); ctx.lineTo(30, 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(34, -41, 5.5, 0, 7); ctx.fill();
  } else {
    // Horns sweeping past the pauldrons
    ctx.strokeStyle = '#f4eedd'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-17, -55, 13, 2.4, 4.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(17, -55, 13, -1.75, 0.75); ctx.stroke();
    // Gate maul with a head like a door
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(30, -14); ctx.lineTo(37, -42); ctx.stroke();
    ctx.fillStyle = '#5a5148';
    ctx.fillRect(22, -62, 30, 21);
    ctx.strokeStyle = '#35353e'; ctx.lineWidth = 3;
    ctx.strokeRect(22, -62, 30, 21);
  }
}

function drawHpBar(ctx, u, cx, topY) {
  const big = u.kind === 'captain' || u.kind === 'brute';
  const w = big ? 68 : 56, h = big ? 11 : 9, x = cx - w / 2;
  ctx.fillStyle = 'rgba(10,8,5,0.85)';
  ctx.fillRect(x - 1.5, topY - 1.5, w + 3, h + 3);
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(x, topY, w, h);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.35 ? C.good : C.hurt;
  if (u.side === 'hollow') ctx.fillStyle = frac > 0.35 ? '#c9b183' : C.hurt;
  ctx.fillRect(x, topY, w * frac, h);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x, topY, w * frac, 2.5);
  // Segment ticks every 5 HP, so damage chunks read at a glance.
  ctx.fillStyle = 'rgba(10,8,5,0.75)';
  for (let hpMark = 5; hpMark < u.maxHp; hpMark += 5) {
    ctx.fillRect(x + (hpMark / u.maxHp) * w - 0.8, topY, 1.6, h);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold ' + (big ? 13 : 11) + 'px "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.hp + '', cx, topY + h / 2 + 0.5);
}

function drawStatusIcons(ctx, u, cx, topY) {
  const kinds = Object.keys(u.status).filter((k) => u.status[k] > 0);
  kinds.forEach((kind, i) => {
    const info = STATUS_INFO[kind];
    const x = cx - 40 + i * 18, y = topY + 5;
    ctx.fillStyle = info.color;
    ctx.beginPath();
    ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 8, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#14100a';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(info.letter, x, y + 0.5);
  });
}

// Intent badge: dark disc with the target keeper initial, red ring if it can strike.
function drawIntentBadge(ctx, state, u, cx, topY) {
  const target = state.units.find((v) => v.id === u.intentTargetId && v.alive);
  if (!target) return;
  const x = cx + 41, y = topY + 5;
  ctx.fillStyle = '#241a0e';
  ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
  ctx.strokeStyle = u.intentKind === 'attack' ? C.hurt : '#c9b183';
  ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#f2e3c2';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(target.initial, x, y + 0.5);
}

function drawFloaters(ctx, state, timeMs) {
  for (const f of state.floaters) {
    const age = (timeMs - f.born) / 1100;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,8,5,0.9)';
    const y = f.y * TILE + 18 - age * 34;
    ctx.strokeText(f.text, f.x * TILE + 36, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x * TILE + 36, y);
  }
  ctx.globalAlpha = 1;
}

export { key };
