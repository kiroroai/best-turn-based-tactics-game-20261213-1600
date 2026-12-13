// EMBERWATCH enemy AI: score every reachable firing tile by expected damage,
// kill bonus and positioning, then show that intent to the player as a badge.

import { reachableTiles, canAttack, damagePreview, dist, key } from './rules.js';
import { terrainInfo } from './maps.js';

// Best plan for one Hollow unit: where to stand and whom to strike (or advance).
export function planEnemyTurn(state, enemy) {
  const reach = reachableTiles(state.map, state.units, enemy);
  const foes = state.units.filter((u) => u.alive && u.side === 'watch');
  let best = null;

  for (const node of reach.values()) {
    const ghost = { ...enemy, x: node.x, y: node.y, movedTiles: node.path.length - 1 };
    for (const foe of foes) {
      if (!canAttack(state.map, ghost, foe)) continue;
      const saved = { x: enemy.x, y: enemy.y, movedTiles: enemy.movedTiles };
      enemy.x = node.x; enemy.y = node.y; enemy.movedTiles = node.path.length - 1;
      const p = damagePreview(state, enemy, foe);
      enemy.x = saved.x; enemy.y = saved.y; enemy.movedTiles = saved.movedTiles;

      let score = p.dmg * (p.hit / 100) * 10;
      if (p.dmg >= foe.hp) score += 90;                 // finish a keeper
      score += (foe.maxHp - foe.hp) * 0.4;              // focus the wounded
      if (foe.kind === 'mender') score += 14;           // hunt the healer
      if (foe.kind === 'longbow' || foe.kind === 'pyrekeeper') score += 8;
      if (p.counter) score -= p.counter.dmg * (p.counter.hit / 100) * 4;
      if (enemy.kind === 'spitter' && dist(ghost, foe) < 2) score -= 30;
      if (enemy.kind === 'shade') score += node.path.length; // shades love a flank run
      if (terrainInfo(state.map, node.x, node.y).cover) score += 6;
      if (terrainInfo(state.map, node.x, node.y).high) score += 6;
      if (!best || score > best.score) best = { score, node, target: foe, preview: p };
    }
  }
  if (best) return { type: 'attack', path: best.node.path, target: best.target, preview: best.preview };

  // No shot in reach: advance toward the nearest keeper, spitters hang back.
  let advance = null;
  for (const node of reach.values()) {
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
    let score = -nearest * 10 - node.cost;
    if (enemy.kind === 'spitter' && nearest < 3) score -= 25;
    if (terrainInfo(state.map, node.x, node.y).cover) score += 4;
    if (!advance || score > advance.score) advance = { score, node };
  }
  const target = foes.sort((a, b) => dist(enemy, a) - dist(enemy, b))[0] || null;
  return { type: 'advance', path: advance ? advance.node.path : [{ x: enemy.x, y: enemy.y }], target };
}

// Refresh every enemy intent badge so the player can plan around it.
export function refreshIntents(state) {
  for (const u of state.units) {
    if (!u.alive || u.side !== 'hollow') continue;
    const plan = planEnemyTurn(state, u);
    u.intentTargetId = plan.target ? plan.target.id : null;
    u.intentKind = plan.type;
  }
}

export function intentLines(state) {
  return state.units
    .filter((u) => u.alive && u.side === 'hollow' && u.intentTargetId)
    .map((u) => {
      const t = state.units.find((v) => v.id === u.intentTargetId);
      return u.name + (u.intentKind === 'attack' ? ' will strike ' : ' is hunting ') + (t ? t.name : '?');
    });
}

export { key };
