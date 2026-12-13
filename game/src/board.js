// EMBERWATCH board renderer: slate mountain tiles, big silhouetted units,
// blue move tiles, red attack range, orange blast, intent badges, HP bars.

import { BOARD_W, BOARD_H, terrainAt } from './maps.js';
import { STATUS_INFO } from './units.js';
import { key } from './rules.js';

// Design tile size; the canvas displays it scaled to 77.5px (775x620 board),
// because the board, not the side panel, owns the frame.
export const TILE = 72;
const DISPLAY_SCALE = 77.5 / 72;

const C = {
  plainA: '#30435c', plainB: '#212f42', path: '#33465e',
  forest: '#1e3a2e', pine: '#2e6b4a', pineDark: '#1c4a31',
  hill: '#4a4234', hillTop: '#6b5f45',
  water: '#17455e', waterLine: '#2e7ba6', bridge: '#7a5a36', bridgeDark: '#5d4429',
  wall: '#4c4c55', wallDark: '#35353e',
  ember: '#ff7a26', emberDeep: '#c7500d', bone: '#e9e2cf', boneShade: '#b8ad92',
  ink: '#14100a', move: 'rgba(47,155,232,0.35)', moveEdge: '#8fd0ff',
  range: 'rgba(226,59,46,0.35)', rangeEdge: '#ff8a7a',
  blast: 'rgba(255,138,26,0.42)', blastEdge: '#ffd28a',
  good: '#57b368', hurt: '#e23b2e',
};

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
  drawOverlays(ctx, state);
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.drawY - b.drawY);
  for (const u of sorted) drawUnit(ctx, state, u, timeMs);
  drawCursor(ctx, state);
  // HP bars and badges last, so tall silhouettes never bury them.
  for (const u of sorted) drawBadges(ctx, state, u);
  drawFloaters(ctx, state, timeMs);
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
  // Stone speckle, fixed per tile.
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(px + 10 + hash(x, y, i) * 52, py + 10 + hash(y, x, i + 9) * 52, 2.2, 0, 7);
    ctx.fill();
  }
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

function drawPines(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  const trees = [[20, 46, 30], [46, 40, 38], [34, 58, 26]];
  for (const [ox, oy, h] of trees) {
    ctx.fillStyle = '#4a3520';
    ctx.fillRect(px + ox - 2.5, py + oy - 4, 5, 9);
    ctx.fillStyle = C.pineDark;
    ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - h); ctx.lineTo(px + ox - h * 0.42, py + oy); ctx.lineTo(px + ox + h * 0.42, py + oy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.pine;
    ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - h); ctx.lineTo(px + ox - h * 0.26, py + oy - h * 0.34); ctx.lineTo(px + ox + h * 0.26, py + oy - h * 0.34);
    ctx.closePath(); ctx.fill();
  }
}

function drawHill(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = C.hillTop;
  ctx.beginPath();
  ctx.moveTo(px + 6, py + 60); ctx.lineTo(px + 26, py + 22); ctx.lineTo(px + 46, py + 34);
  ctx.lineTo(px + 58, py + 18); ctx.lineTo(px + 68, py + 60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.moveTo(px + 58, py + 18); ctx.lineTo(px + 64, py + 30); ctx.lineTo(px + 52, py + 30);
  ctx.closePath(); ctx.fill();
}

function drawWater(ctx, x, y, timeMs) {
  const px = x * TILE, py = y * TILE;
  ctx.strokeStyle = C.waterLine; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const drift = Math.sin(timeMs / 700 + x + y) * 3;
  for (let i = 0; i < 3; i++) {
    const wy = py + 18 + i * 18;
    ctx.beginPath();
    ctx.moveTo(px + 10 + drift, wy);
    ctx.quadraticCurveTo(px + 26 + drift, wy - 6, px + 40 + drift, wy);
    ctx.quadraticCurveTo(px + 52 + drift, wy + 5, px + 63 + drift, wy);
    ctx.stroke();
  }
}

function drawBridge(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = C.water; tileRect(ctx, x, y);
  ctx.fillStyle = C.bridge;
  ctx.fillRect(px, py + 10, TILE, TILE - 20);
  ctx.fillStyle = C.bridgeDark;
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 18, py + 10, 4, TILE - 20);
  ctx.fillRect(px, py + 10, TILE, 5); ctx.fillRect(px, py + TILE - 15, TILE, 5);
}

function drawRuinWall(ctx, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = C.wall;
  ctx.fillRect(px + 5, py + 12, TILE - 10, TILE - 18);
  ctx.fillStyle = C.wallDark;
  ctx.fillRect(px + 5, py + 30, TILE - 10, 4);
  ctx.fillRect(px + 5, py + 48, TILE - 10, 4);
  ctx.fillRect(px + 26, py + 12, 4, 18); ctx.fillRect(px + 44, py + 34, 4, 14);
  ctx.fillStyle = '#6a6a76';
  ctx.fillRect(px + 5, py + 12, TILE - 10, 7);
  ctx.fillRect(px + 40, py + 4, 18, 10);
}

function drawBeacon(ctx, x, y, timeMs) {
  const px = x * TILE, py = y * TILE;
  // The one deliberate glow: the beacon flame is the point of the whole game.
  const flicker = 1 + Math.sin(timeMs / 160) * 0.12;
  const glow = ctx.createRadialGradient(px + 36, py + 20, 4, px + 36, py + 20, 52);
  glow.addColorStop(0, 'rgba(255,154,31,0.55)');
  glow.addColorStop(1, 'rgba(255,154,31,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 16, py - 32, TILE + 32, TILE + 40);
  ctx.fillStyle = '#5a5148';
  ctx.beginPath();
  ctx.moveTo(px + 20, py + 68); ctx.lineTo(px + 26, py + 26); ctx.lineTo(px + 46, py + 26); ctx.lineTo(px + 52, py + 68);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3c362e';
  ctx.fillRect(px + 22, py + 20, 28, 8);
  ctx.fillStyle = '#241a0e';
  ctx.fillRect(px + 31, py + 44, 10, 16);
  // Flame
  ctx.fillStyle = C.ember;
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 20 - 27 * flicker);
  ctx.quadraticCurveTo(px + 50, py + 10, px + 44, py + 20);
  ctx.quadraticCurveTo(px + 36, py + 26, px + 28, py + 20);
  ctx.quadraticCurveTo(px + 22, py + 10, px + 36, py + 20 - 27 * flicker);
  ctx.fill();
  ctx.fillStyle = '#ffd28a';
  ctx.beginPath(); ctx.arc(px + 36, py + 16, 5.5, 0, 7); ctx.fill();
}

function drawOverlays(ctx, state) {
  // Translucent fills with thick edges: terrain and checkerboard stay
  // visible underneath, the colour coding reads from the border.
  const paint = (tiles, fill, edge, inset = 3) => {
    for (const t of tiles) {
      ctx.fillStyle = fill; tileRect(ctx, t.x, t.y, inset);
      ctx.strokeStyle = edge; ctx.lineWidth = 4.5;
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
  if (u.kind === 'captain') return 1.45;
  if (u.kind === 'brute') return 1.38;
  if (u.kind === 'rider') return 1.22;
  return 1.3;
}

function drawUnit(ctx, state, u, timeMs) {
  const cx = u.drawX * TILE + 36;
  const baseY = u.drawY * TILE + 67;
  const bob = state.reducedMotion ? 0 : Math.sin(timeMs / 420 + u.id * 1.7) * 1.6;
  const scale = unitScale(u);
  const isCurrent = state.currentId === u.id && state.screen === 'battle';
  const isTarget = state.previewTargetId === u.id;

  // Ground shadow and selection rings.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, baseY + 3, 26 * scale, 7.5, 0, 0, 7); ctx.fill();
  if (isCurrent) ring(ctx, cx, baseY + 2, 32, C.ember, 4.5);
  if (isTarget) ring(ctx, cx, baseY + 2, 32, C.hurt, 4.5);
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
  const lift = u.kind === 'captain' ? -38 : u.kind === 'brute' ? -32 : u.kind === 'rider' ? -30 : -15;
  const topY = u.drawY * TILE + lift;
  drawHpBar(ctx, u, cx, topY);
  drawStatusIcons(ctx, u, cx, topY);
  if (u.side === 'hollow') drawIntentBadge(ctx, state, u, cx, topY);
}

function ring(ctx, cx, cy, r, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.34, 0, 0, 7); ctx.stroke();
}

function drawBody(ctx, u) {
  const watch = u.side === 'watch';
  const cloak = watch ? C.emberDeep : u.kind === 'shade' ? '#232c3a' : C.boneShade;
  const cloth = watch ? C.ember : u.kind === 'shade' ? '#3d4a5f' : C.bone;
  const skin = watch ? '#f0c297' : '#ddd3ba';

  if (u.kind === 'rider') return drawRider(ctx, cloak, cloth, skin);
  if (u.kind === 'brute' || u.kind === 'captain') return drawBrute(ctx, u, cloak, cloth);

  // Cloak body: a bold trapezoid, wide at the hem.
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-19, 0); ctx.lineTo(-12, -34); ctx.lineTo(12, -34); ctx.lineTo(19, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-12, -34); ctx.lineTo(12, -34); ctx.lineTo(14, -8); ctx.lineTo(-14, -8);
  ctx.closePath(); ctx.fill();
  // Belt
  ctx.fillStyle = C.ink; ctx.fillRect(-13, -16, 26, 5);
  // Hood behind the head, then a big readable face
  if (watch) {
    ctx.fillStyle = cloak;
    ctx.beginPath(); ctx.arc(0, -43, 14.5, 0, 7); ctx.fill();
  }
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -42, 11, 0, 7); ctx.fill();
  if (watch) {
    ctx.fillStyle = '#241a0e';
    ctx.beginPath(); ctx.arc(-4, -42, 2, 0, 7); ctx.arc(4, -42, 2, 0, 7); ctx.fill();
  } else {
    // Hollow eyes: two dark pits
    ctx.fillStyle = '#14100a';
    ctx.beginPath(); ctx.arc(-4, -42, 2.6, 0, 7); ctx.arc(4, -42, 2.6, 0, 7); ctx.fill();
    ctx.fillRect(-3, -35, 6, 2.5);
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
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(-20, -22, 6.5, 0, 7); ctx.fill();
  } else if (u.kind === 'longbow') {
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
    for (const ry of [-26, -20, -14]) {
      ctx.beginPath(); ctx.moveTo(-9, ry); ctx.quadraticCurveTo(0, ry + 4, 9, ry); ctx.stroke();
    }
  } else if (u.kind === 'spitter') {
    // Swollen fog sac on the back, dripping maw
    ctx.fillStyle = '#7ac74f';
    ctx.beginPath(); ctx.arc(-17, -36, 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#a5dd8a';
    ctx.beginPath(); ctx.arc(-22, -42, 6.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#3d6b28';
    ctx.beginPath(); ctx.arc(7, -34, 6.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7ac74f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(7, -28); ctx.lineTo(7, -18); ctx.stroke();
  } else if (u.kind === 'shade') {
    // Deep hood, twin fog knives held wide
    ctx.fillStyle = '#2c3442';
    ctx.beginPath(); ctx.arc(0, -43, 15, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillRect(-15, -47, 30, 9);
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath(); ctx.arc(-4, -42, 2.6, 0, 7); ctx.arc(4, -42, 2.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(-32, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -20); ctx.lineTo(32, -6); ctx.stroke();
  }
}

function drawRider(ctx, cloak, cloth, skin) {
  // Horse first and big: barrel body, arched neck, head, four legs, tail.
  // The rider sits small on top; the horse is the silhouette.
  ctx.fillStyle = '#54391f';
  ctx.beginPath(); ctx.moveTo(-27, -30); ctx.lineTo(-40, -4); ctx.lineTo(-27, -6); ctx.closePath(); ctx.fill();
  ctx.fillRect(-24, -15, 7, 16); ctx.fillRect(-13, -14, 7, 15);
  ctx.fillRect(13, -14, 7, 15); ctx.fillRect(23, -15, 7, 16);
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath(); ctx.ellipse(0, -21, 30, 14.5, 0, 0, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(17, -30); ctx.lineTo(33, -52); ctx.lineTo(46, -45); ctx.lineTo(44, -36); ctx.lineTo(30, -22);
  ctx.closePath(); ctx.fill();
  // Mane and ear
  ctx.fillStyle = '#3a2812';
  ctx.beginPath();
  ctx.moveTo(19, -32); ctx.lineTo(33, -54); ctx.lineTo(37, -50); ctx.lineTo(26, -28);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(34, -52); ctx.lineTo(36, -60); ctx.lineTo(40, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#14100a';
  ctx.beginPath(); ctx.arc(39, -46, 2.6, 0, 7); ctx.fill();
  // Ember saddle blanket, then the rider
  ctx.fillStyle = C.emberDeep;
  ctx.fillRect(-13, -36, 24, 13);
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-9, -32); ctx.lineTo(-7, -54); ctx.lineTo(8, -54); ctx.lineTo(10, -32);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -61, 9.5, 0, 7); ctx.fill();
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
    // Ember-deep cape flaring wider than the body: boss mass
    ctx.fillStyle = '#7a2c08';
    ctx.beginPath();
    ctx.moveTo(-30, 2); ctx.lineTo(-21, -42); ctx.lineTo(21, -42); ctx.lineTo(30, 2);
    ctx.closePath(); ctx.fill();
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
  // Head
  ctx.fillStyle = '#ddd3ba';
  ctx.beginPath(); ctx.arc(0, -51, 12.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#14100a';
  ctx.beginPath(); ctx.arc(-5, -51, 3.2, 0, 7); ctx.arc(5, -51, 3.2, 0, 7); ctx.fill();
  ctx.fillRect(-4, -43, 8, 3);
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
