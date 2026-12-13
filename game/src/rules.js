// EMBERWATCH rules: seeded dice, pathfinding, line of sight, damage with named
// modifiers, counterattacks, flanking, height, guard aura, charge and status.

import { BOARD_W, BOARD_H, terrainAt, terrainInfo } from './maps.js';

// Deterministic RNG so a seed always replays the same battle.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function isPassable(map, units, x, y, mover) {
  if (!inBoard(x, y)) return false;
  if (terrainInfo(map, x, y).moveCost === Infinity) return false;
  const occ = unitAt(units, x, y);
  return !occ || occ === mover;
}

// Dijkstra over terrain costs. Returns Map key -> {x, y, cost, path:[{x,y}...]}.
export function reachableTiles(map, units, unit) {
  const limit = unit.status.root ? 0 : unit.move;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isPassable(map, units, nx, ny, unit)) continue;
      const cost = cur.cost + terrainInfo(map, nx, ny).moveCost;
      if (cost > limit) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  return best;
}

// Bresenham line; ruin walls and the beacon block sight, forest does not.
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 40; guard++) {
    if (x === bx && y === by) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== bx || y !== by) && terrainInfo(map, x, y).blocksSight) return false;
  }
  return true;
}

export function weaponRange(unit, bonus = 0) {
  return { min: unit.rangeMin, max: unit.rangeMax + bonus };
}

// Tiles a unit could strike from where it stands (red overlay).
export function attackTiles(map, unit, bonus = 0) {
  const { min, max } = weaponRange(unit, bonus);
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= min && d <= max && hasLineOfSight(map, unit.x, unit.y, x, y)) tiles.push({ x, y });
  }
  return tiles;
}

export function canAttack(map, attacker, target, bonus = 0) {
  const { min, max } = weaponRange(attacker, bonus);
  const d = dist(attacker, target);
  return d >= min && d <= max && hasLineOfSight(map, attacker.x, attacker.y, target.x, target.y);
}

// An ally standing on the far side of the target grants a flanking bonus.
export function isFlanking(units, attacker, target) {
  const ox = target.x + (target.x - attacker.x);
  const oy = target.y + (target.y - attacker.y);
  const ally = unitAt(units, ox, oy);
  return !!(ally && ally.side === attacker.side && ally !== attacker);
}

export function guardAuraValue(units, defender, upgrades) {
  if (defender.side !== 'watch') return 0;
  const wardenNear = units.some((u) => u.alive && u.kind === 'warden' && u !== defender && dist(u, defender) === 1);
  if (!wardenNear) return 0;
  return 2 + (upgrades.aegis ? 1 : 0);
}

// The full preview the panel shows: damage, hit, crit, counter and every modifier.
export function damagePreview(state, attacker, target, opts = {}) {
  const map = state.map;
  const mods = [];
  let dmg = attacker.atk + (opts.dmgBonus || 0);
  let hit = attacker.hit + (opts.hitBonus || 0);
  let crit = 10;

  const atkHigh = terrainInfo(map, attacker.x, attacker.y).high;
  const defHigh = terrainInfo(map, target.x, target.y).high;
  if (atkHigh && !defHigh) { dmg += 1; hit += 10; mods.push('High ground: +1 damage, +10 hit'); }
  if (defHigh && !atkHigh) { hit -= 10; mods.push('Target on high ground: -10 hit'); }
  if (terrainInfo(map, target.x, target.y).cover && !opts.ignoreCover) {
    hit -= 20; dmg -= 1; mods.push('Forest cover: -20 hit, -1 damage');
  }
  if (isFlanking(state.units, attacker, target)) {
    dmg += 2; crit += 10; mods.push('Flanking: +2 damage, +10 crit');
  }
  if (attacker.kind === 'rider' && attacker.movedTiles >= 4) {
    dmg += 3; mods.push('Charge after 4+ tiles: +3 damage');
  }
  const aura = guardAuraValue(state.units, target, state.upgrades);
  if (aura) { dmg -= aura; mods.push('Warden guard aura: -' + aura + ' damage'); }
  if (target.guardRounds > 0) { dmg -= 3; mods.push('Shield Wall: -3 damage'); }

  dmg = Math.max(1, dmg - target.def);
  hit = Math.max(30, Math.min(100, hit));

  let counter = null;
  if (!opts.noCounter && target.alive && canAttack(map, target, attacker)) {
    const back = damagePreview(state, target, attacker, { noCounter: true });
    counter = { dmg: Math.max(1, Math.round(back.dmg * 0.7)), hit: back.hit };
  }
  return { dmg, hit, crit, counter, mods };
}

// Resolve one strike. Returns event lines for the log and floating text.
export function resolveStrike(state, attacker, target, opts = {}) {
  const p = damagePreview(state, attacker, target, opts);
  const events = [];
  const roll = Math.floor(state.rng() * 100);
  if (roll >= p.hit) {
    const why = terrainInfo(state.map, target.x, target.y).cover && !opts.ignoreCover
      ? 'forest cover' : (terrainInfo(state.map, target.x, target.y).high ? 'high ground' : 'the fog');
    events.push({ type: 'miss', unit: target, text: 'MISS', log: attacker.name + ' missed ' + target.name + ': ' + why + ' (' + roll + ' vs ' + p.hit + '%)' });
    return { hit: false, events, preview: p };
  }
  const crit = state.rng() * 100 < p.crit;
  const dealt = crit ? Math.round(p.dmg * 1.6) : p.dmg;
  target.hp -= dealt;
  target.flash = 1;
  events.push({
    type: crit ? 'crit' : 'hit', unit: target, text: (crit ? 'CRIT ' : '') + '-' + dealt,
    log: attacker.name + (crit ? ' crits ' : ' hits ') + target.name + ' for ' + dealt + (target.hp <= 0 ? ': down' : ' (' + Math.max(0, target.hp) + ' HP left)'),
  });
  if (target.hp <= 0) { target.alive = false; target.hp = 0; }
  if (target.alive) applyOnHitStatus(attacker, target, events);
  if (target.alive && (attacker.kind === 'brute' || opts.knockback)) knockback(state, attacker, target, events);
  return { hit: true, crit, dealt, events, preview: p };
}

function applyOnHitStatus(attacker, target, events) {
  if (attacker.kind === 'pyrekeeper' && !target.status.burn) {
    target.status.burn = 2;
    events.push({ type: 'status', unit: target, text: 'BURNING', log: target.name + ' is burning' });
  }
  if (attacker.kind === 'spitter' && !target.status.poison) {
    target.status.poison = 2;
    events.push({ type: 'status', unit: target, text: 'POISONED', log: target.name + ' is poisoned' });
  }
  if (attacker.kind === 'shade' && !target.status.root) {
    target.status.root = 1;
    events.push({ type: 'status', unit: target, text: 'ROOTED', log: target.name + ' is rooted by fog snares' });
  }
}

export function knockback(state, attacker, target, events) {
  const nx = target.x + Math.sign(target.x - attacker.x);
  const ny = target.y + Math.sign(target.y - attacker.y);
  if (isPassable(state.map, state.units, nx, ny, target)) {
    target.x = nx; target.y = ny; target.drawX = nx; target.drawY = ny;
    events.push({ type: 'status', unit: target, text: 'PUSHED', log: target.name + ' is knocked back' });
  }
}

// Status damage at the start of a unit turn. Returns log lines.
export function tickStatus(state, unit) {
  const lines = [];
  if (unit.status.burn) {
    const dmg = 3 + (state.upgrades.pyre ? 2 * state.upgrades.pyre : 0);
    unit.hp -= dmg; unit.flash = 1;
    lines.push(unit.name + ' burns for ' + dmg);
    unit.status.burn--;
    if (!unit.status.burn) delete unit.status.burn;
  }
  if (unit.status.poison) {
    unit.hp -= 2; unit.flash = 1;
    lines.push(unit.name + ' takes 2 poison damage');
    unit.status.poison--;
    if (!unit.status.poison) delete unit.status.poison;
  }
  if (unit.hp <= 0) { unit.hp = 0; unit.alive = false; lines.push(unit.name + ' falls to status damage'); }
  return lines;
}

// Beacon towers heal adjacent watch keepers at the start of each round.
export function beaconHeal(state) {
  const lines = [];
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    if (terrainAt(state.map, x, y) !== 'B') continue;
    for (const u of state.units) {
      if (u.alive && u.side === 'watch' && Math.abs(u.x - x) + Math.abs(u.y - y) === 1 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + 4);
        lines.push('The beacon mends ' + u.name + ' for 4');
      }
    }
  }
  return lines;
}

// Initiative order: speed first, watch wins ties.
export function buildTurnOrder(units) {
  return units.filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === 'watch' ? -1 : 1) || a.id - b.id)
    .map((u) => u.id);
}

export function campaignGrade(stats) {
  const score = 100 - stats.turns * 1.2 - stats.lost * 14 - stats.maps * 4;
  if (score >= 78) return 'S';
  if (score >= 62) return 'A';
  if (score >= 46) return 'B';
  if (score >= 30) return 'C';
  return 'D';
}
