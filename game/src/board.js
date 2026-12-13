// EMBERWATCH board renderer: slate mountain tiles, big silhouetted units,
// blue move tiles, red attack range, orange blast, intent badges, HP bars.

import { BOARD_W, BOARD_H, terrainAt } from './maps.js';
import { STATUS_INFO } from './units.js';
import { key } from './rules.js';

// Design tile size; the canvas displays it scaled to 68px so the HUD fits 720p.
export const TILE = 72;
const DISPLAY_SCALE = 68 / 72;

const C = {
  plainA: '#2b3a4d', plainB: '#263445', path: '#33465e',
  forest: '#1e3a2e', pine: '#2e6b4a', pineDark: '#1c4a31',
  hill: '#4a4234', hillTop: '#6b5f45',
  water: '#17455e', waterLine: '#2e7ba6', bridge: '#7a5a36', bridgeDark: '#5d4429',
  wall: '#4c4c55', wallDark: '#35353e',
  ember: '#ff7a26', emberDeep: '#c7500d', bone: '#e9e2cf', boneShade: '#b8ad92',
  ink: '#14100a', move: 'rgba(47,155,232,0.55)', moveEdge: '#7cc4ff',
  range: 'rgba(226,59,46,0.45)', rangeEdge: '#ff7a6b',
  blast: 'rgba(255,138,26,0.65)', blastEdge: '#ffd28a',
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
  ctx.strokeStyle = 'rgba(6,10,16,0.55)';
  ctx.lineWidth = 1.5;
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
  ctx.moveTo(px + 36, py + 20 - 20 * flicker);
  ctx.quadraticCurveTo(px + 47, py + 12, px + 42, py + 20);
  ctx.quadraticCurveTo(px + 36, py + 25, px + 30, py + 20);
  ctx.quadraticCurveTo(px + 25, py + 12, px + 36, py + 20 - 20 * flicker);
  ctx.fill();
  ctx.fillStyle = '#ffd28a';
  ctx.beginPath(); ctx.arc(px + 36, py + 17, 4.5, 0, 7); ctx.fill();
}

function drawOverlays(ctx, state) {
  const paint = (tiles, fill, edge, inset = 3) => {
    for (const t of tiles) {
      ctx.fillStyle = fill; tileRect(ctx, t.x, t.y, inset);
      ctx.strokeStyle = edge; ctx.lineWidth = 2.5;
      ctx.strokeRect(t.x * TILE + inset, t.y * TILE + inset, TILE - inset * 2, TILE - inset * 2);
    }
  };
  if (state.moveTiles) paint([...state.moveTiles.values()], C.move, C.moveEdge, 3);
  // Range painted after movement so red stays readable where the two overlap.
  if (state.rangeTiles) paint(state.rangeTiles, C.range, C.rangeEdge, 9);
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

function drawUnit(ctx, state, u, timeMs) {
  const cx = u.drawX * TILE + 36;
  const baseY = u.drawY * TILE + 62;
  const bob = state.reducedMotion ? 0 : Math.sin(timeMs / 420 + u.id * 1.7) * 1.6;
  const scale = u.kind === 'captain' ? 1.32 : u.kind === 'brute' ? 1.18 : 1;
  const isCurrent = state.currentId === u.id && state.screen === 'battle';
  const isTarget = state.previewTargetId === u.id;

  // Ground shadow and selection rings.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, baseY + 3, 24 * scale, 7, 0, 0, 7); ctx.fill();
  if (isCurrent) ring(ctx, cx, baseY + 2, 29, C.ember, 4);
  if (isTarget) ring(ctx, cx, baseY + 2, 29, C.hurt, 4);
  if (u.side === 'watch') ring(ctx, cx, baseY + 2, 25, 'rgba(255,122,38,0.65)', 2.5);
  else ring(ctx, cx, baseY + 2, 25, 'rgba(233,226,207,0.55)', 2.5);

  ctx.save();
  ctx.translate(cx, baseY + bob);
  ctx.scale(scale, scale);
  if (u.flash > 0) { ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(timeMs / 45)); }
  drawBody(ctx, u);
  ctx.restore();
  ctx.globalAlpha = 1;

  drawHpBar(ctx, u, cx, u.drawY * TILE + 4);
  drawStatusIcons(ctx, u, cx, u.drawY * TILE + 4);
  if (u.side === 'hollow') drawIntentBadge(ctx, state, u, cx, u.drawY * TILE + 4);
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
  ctx.moveTo(-17, 0); ctx.lineTo(-11, -34); ctx.lineTo(11, -34); ctx.lineTo(17, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-11, -34); ctx.lineTo(11, -34); ctx.lineTo(13, -8); ctx.lineTo(-13, -8);
  ctx.closePath(); ctx.fill();
  // Belt
  ctx.fillStyle = C.ink; ctx.fillRect(-12, -16, 24, 5);
  // Hood behind the head, then a big readable face
  if (watch) {
    ctx.fillStyle = cloak;
    ctx.beginPath(); ctx.arc(0, -43, 14, 0, 7); ctx.fill();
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
  drawWeapon(ctx, u);
}

function drawWeapon(ctx, u) {
  ctx.lineCap = 'round';
  if (u.kind === 'warden') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, -56); ctx.stroke();
    ctx.fillStyle = '#d9dee6';
    ctx.beginPath(); ctx.moveTo(16, -70); ctx.lineTo(11, -54); ctx.lineTo(21, -54); ctx.closePath(); ctx.fill();
    // Round shield with ember boss
    ctx.fillStyle = '#5a5148';
    ctx.beginPath(); ctx.arc(-17, -22, 13, 0, 7); ctx.fill();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(-17, -22, 5.5, 0, 7); ctx.fill();
  } else if (u.kind === 'longbow') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(14, -30, 24, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#f2e3c2'; ctx.lineWidth = 2;
    const top = [14 + 24 * Math.cos(-1.25), -30 + 24 * Math.sin(-1.25)];
    const bot = [14 + 24 * Math.cos(1.25), -30 + 24 * Math.sin(1.25)];
    ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(bot[0], bot[1]); ctx.stroke();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(2, -30); ctx.lineTo(34, -30); ctx.stroke();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.moveTo(40, -30); ctx.lineTo(32, -35); ctx.lineTo(32, -25); ctx.closePath(); ctx.fill();
  } else if (u.kind === 'pyrekeeper') {
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(19, -48); ctx.stroke();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(20, -56, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd28a';
    ctx.beginPath(); ctx.arc(20, -58, 4.5, 0, 7); ctx.fill();
  } else if (u.kind === 'mender') {
    ctx.strokeStyle = '#6b5322'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(15, -52); ctx.stroke();
    ctx.fillStyle = '#57b368';
    ctx.fillRect(11, -64, 8, 20); ctx.fillRect(5, -58, 20, 8);
    // Satchel
    ctx.fillStyle = '#f2e3c2'; ctx.fillRect(-19, -18, 12, 12);
    ctx.fillStyle = C.hurt; ctx.fillRect(-15.5, -16, 5, 8); ctx.fillRect(-17, -14.5, 8, 5);
  } else if (u.kind === 'husk') {
    ctx.strokeStyle = C.bone; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-12, -26); ctx.lineTo(-24, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, -26); ctx.lineTo(24, -10); ctx.stroke();
    ctx.fillStyle = '#f4eedd';
    for (const sx of [-24, 24]) for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 5, -6); ctx.lineTo(sx + i * 5 - 2, 3); ctx.lineTo(sx + i * 5 + 3, -5);
      ctx.closePath(); ctx.fill();
    }
  } else if (u.kind === 'spitter') {
    // Swollen fog sac on the back, dripping maw
    ctx.fillStyle = '#7ac74f';
    ctx.beginPath(); ctx.arc(-14, -34, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#a5dd8a';
    ctx.beginPath(); ctx.arc(-17, -38, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#3d6b28';
    ctx.beginPath(); ctx.arc(6, -34, 5, 0, 7); ctx.fill();
  } else if (u.kind === 'shade') {
    // Deep hood, twin fog knives
    ctx.fillStyle = '#2c3442';
    ctx.beginPath(); ctx.arc(0, -43, 13, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillRect(-13, -46, 26, 8);
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath(); ctx.arc(-4, -42, 2.4, 0, 7); ctx.arc(4, -42, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-14, -18); ctx.lineTo(-26, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -18); ctx.lineTo(26, -8); ctx.stroke();
  }
}

function drawRider(ctx, cloak, cloth, skin) {
  // Horse: barrel body, neck, head, legs, tail
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath(); ctx.ellipse(0, -20, 26, 13, 0, 0, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(16, -28); ctx.lineTo(30, -46); ctx.lineTo(40, -40); ctx.lineTo(28, -22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#54391f';
  ctx.beginPath(); ctx.moveTo(-24, -28); ctx.lineTo(-34, -6); ctx.lineTo(-24, -8); ctx.closePath(); ctx.fill();
  ctx.fillRect(-20, -14, 6, 15); ctx.fillRect(12, -14, 6, 15);
  ctx.fillStyle = '#14100a';
  ctx.beginPath(); ctx.arc(33, -41, 2.4, 0, 7); ctx.fill();
  // Rider torso and lance
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-9, -30); ctx.lineTo(-7, -52); ctx.lineTo(8, -52); ctx.lineTo(10, -30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -59, 9, 0, 7); ctx.fill();
  ctx.fillStyle = cloak;
  ctx.beginPath(); ctx.arc(0, -61, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-16, -44); ctx.lineTo(38, -58); ctx.stroke();
  ctx.fillStyle = '#d9dee6';
  ctx.beginPath(); ctx.moveTo(50, -61); ctx.lineTo(36, -63); ctx.lineTo(38, -53); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.ember;
  ctx.beginPath(); ctx.moveTo(30, -57); ctx.lineTo(16, -50); ctx.lineTo(28, -50); ctx.closePath(); ctx.fill();
}

function drawBrute(ctx, u, cloak, cloth) {
  const captain = u.kind === 'captain';
  // Massive shoulders and arms
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-24, 0); ctx.lineTo(-20, -40); ctx.lineTo(20, -40); ctx.lineTo(24, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-20, -40); ctx.lineTo(20, -40); ctx.lineTo(17, -14); ctx.lineTo(-17, -14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = cloth; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(-19, -36); ctx.lineTo(-28, -12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(19, -36); ctx.lineTo(28, -14); ctx.stroke();
  // Head with horns or a broken crown
  ctx.fillStyle = '#ddd3ba';
  ctx.beginPath(); ctx.arc(0, -50, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#14100a';
  ctx.beginPath(); ctx.arc(-5, -50, 3, 0, 7); ctx.arc(5, -50, 3, 0, 7); ctx.fill();
  if (captain) {
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.moveTo(-13, -58); ctx.lineTo(-13, -72); ctx.lineTo(-6, -62); ctx.lineTo(0, -76);
    ctx.lineTo(6, -62); ctx.lineTo(13, -72); ctx.lineTo(13, -58);
    ctx.closePath(); ctx.fill();
    // Bellbreaker greatsword, point down
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(30, -34); ctx.lineTo(30, -18); ctx.stroke();
    ctx.fillStyle = '#d9dee6';
    ctx.beginPath();
    ctx.moveTo(24, -18); ctx.lineTo(36, -18); ctx.lineTo(33, 2); ctx.lineTo(30, 8); ctx.lineTo(27, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(30, -36, 4.5, 0, 7); ctx.fill();
  } else {
    ctx.strokeStyle = '#f4eedd'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(-14, -56, 8, 2.6, 4.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, -56, 8, -1.5, 0.5); ctx.stroke();
    // Gate maul
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(28, -14); ctx.lineTo(34, -40); ctx.stroke();
    ctx.fillStyle = '#5a5148';
    ctx.fillRect(24, -54, 22, 16);
  }
}

function drawHpBar(ctx, u, cx, topY) {
  const w = 52, h = 9, x = cx - w / 2;
  ctx.fillStyle = 'rgba(10,8,5,0.85)';
  ctx.fillRect(x - 1.5, topY - 1.5, w + 3, h + 3);
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(x, topY, w, h);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.35 ? C.good : C.hurt;
  if (u.side === 'hollow') ctx.fillStyle = frac > 0.35 ? '#c9b183' : C.hurt;
  ctx.fillRect(x, topY, w * frac, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.hp + '', cx, topY + h / 2 + 0.5);
}

function drawStatusIcons(ctx, u, cx, topY) {
  const kinds = Object.keys(u.status).filter((k) => u.status[k] > 0);
  kinds.forEach((kind, i) => {
    const info = STATUS_INFO[kind];
    const x = cx - 30 + i * 17, y = topY + 20;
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
  const x = cx + 31, y = topY + 6;
  ctx.fillStyle = '#241a0e';
  ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill();
  ctx.strokeStyle = u.intentKind === 'attack' ? C.hurt : '#c9b183';
  ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#f2e3c2';
  ctx.font = 'bold 12px Georgia, serif';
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
