// EMBERWATCH main: campaign state machine, initiative turns, player phases
// (move, act, target), enemy phase, draft, endings, keyboard and mouse input.

import { MAPS, BOARD_W, BOARD_H } from './maps.js';
import { makeUnit, UPGRADES } from './units.js';
import {
  makeRng, reachableTiles, attackTiles, canAttack, damagePreview, resolveStrike,
  tickStatus, beaconHeal, buildTurnOrder, campaignGrade, unitAt, dist, key,
} from './rules.js';
import { planEnemyTurn, refreshIntents } from './ai.js';
import { drawBoard, TILE } from './board.js';
import { renderHud, showBanner, hideBanner, showDraft, showEnding } from './view.js';
import { sfx, setSoundEnabled, soundEnabled } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const state = {
  screen: 'title', phase: 'title', mapIndex: 0, map: MAPS[0], round: 1,
  units: [], order: [], turnIdx: 0, currentId: null, inspectId: null,
  cursor: { x: 2, y: 3 }, moveTiles: null, rangeTiles: null, blastTiles: null,
  pathPreview: null, preview: null, previewTargetId: null, pendingTargetId: null,
  pendingTile: null, phaseHint: '', actions: [], log: [], floaters: [],
  upgrades: {}, tonics: 2, stats: { turns: 0, lost: 0, kills: 0, maps: 0 },
  rng: makeRng(1), seed: 1, busy: false, frozen: false, fast: false,
  bossReinforced: false, preMove: null,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  errors: [],
};
window.addEventListener('error', (e) => state.errors.push(String(e.message)));

const current = () => state.units.find((u) => u.id === state.currentId) || null;
const delay = (ms) => new Promise((r) => setTimeout(r, state.fast ? 5 : state.reducedMotion ? ms * 0.3 : ms));
const refresh = () => renderHud(state, { onAction });

function logLine(text) {
  state.log.push(text);
  if (state.log.length > 30) state.log.shift();
}

function floater(unit, text, color = '#ffffff') {
  state.floaters.push({ x: unit.x, y: unit.y, text, color, born: performance.now() });
}

// ---------- Campaign and map setup ----------

function newCampaign(seed) {
  state.seed = seed;
  state.rng = makeRng(seed);
  state.upgrades = {};
  state.tonics = 2;
  state.stats = { turns: 0, lost: 0, kills: 0, maps: 0 };
  state.log = [];
  startMap(0, null);
}

function startMap(index, carriedSquad) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.round = 1;
  state.bossReinforced = false;
  const watch = carriedSquad || state.map.watch.map(([kind, x, y]) => makeUnit(kind, x, y, state.upgrades));
  watch.forEach((u, i) => {
    const [, x, y] = state.map.watch[i];
    u.x = x; u.y = y; u.drawX = x; u.drawY = y; u.status = {}; u.cooldown = 0; u.guardRounds = 0;
  });
  const hollow = state.map.hollow.map(([kind, x, y]) => makeUnit(kind, x, y));
  state.units = [...watch, ...hollow];
  state.order = buildTurnOrder(state.units);
  state.turnIdx = -1;
  state.currentId = null;
  state.inspectId = watch[0].id;
  state.cursor = { x: watch[0].x, y: watch[0].y };
  clearOverlays();
  refreshIntents(state);
  logLine('Map ' + (index + 1) + ': ' + state.map.name + '. ' + state.map.objectiveNote);
}

function clearOverlays() {
  state.moveTiles = null; state.rangeTiles = null; state.blastTiles = null;
  state.pathPreview = null; state.preview = null; state.previewTargetId = null;
  state.pendingTargetId = null; state.pendingTile = null;
}

function startBattle() {
  document.getElementById('title-screen').hidden = true;
  state.screen = 'battle';
  sfx.bell();
  showBanner(state.map.name, 1200);
  runTurns();
}

// ---------- Turn engine ----------

async function runTurns() {
  if (state.busy || state.screen !== 'battle') return;
  state.busy = true;
  while (state.screen === 'battle') {
    const unit = nextUnit();
    if (!unit) break;
    if (checkMapEnd()) break;
    const diedToStatus = beginUnitTurn(unit);
    refresh();
    if (diedToStatus) { await delay(350); continue; }
    if (unit.side === 'watch') {
      enterMovePhase(unit);
      state.busy = false;
      refresh();
      return;
    }
    await enemyTurn(unit);
    if (checkMapEnd()) break;
    await delay(220);
  }
  state.busy = false;
  refresh();
}

function nextUnit() {
  for (let guard = 0; guard < 60; guard++) {
    state.turnIdx++;
    if (state.turnIdx >= state.order.length) {
      state.turnIdx = 0;
      state.round++;
      state.stats.turns++;
      for (const line of beaconHeal(state)) logLine(line);
      if (state.map.fogTurns && state.round > state.map.fogTurns) {
        logLine('The fog closes over the causeway.');
        endCampaign(false);
        return null;
      }
      logLine('Round ' + state.round + ' begins.');
    }
    const unit = state.units.find((u) => u.id === state.order[state.turnIdx]);
    if (unit && unit.alive) return unit;
  }
  return null;
}

function beginUnitTurn(unit) {
  state.currentId = unit.id;
  state.inspectId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  state.preMove = null;
  unit.movedTiles = 0;
  unit.rootedThisTurn = !!unit.status.root;
  if (unit.cooldown > 0) unit.cooldown--;
  if (unit.guardRounds > 0) unit.guardRounds--;
  const lines = tickStatus(state, unit);
  for (const line of lines) { logLine(line); floater(unit, 'STATUS', '#ffb26b'); }
  if (!unit.alive) { noteDeath(unit); return true; }
  return false;
}

function noteDeath(unit) {
  if (unit.side === 'hollow') state.stats.kills++;
  else state.stats.lost++;
  floater(unit, 'DOWN', '#ff7a6b');
  sfx.death();
}

function endPlayerTurn() {
  const unit = current();
  if (unit && unit.rootedThisTurn) delete unit.status.root;
  state.preMove = null;
  clearOverlays();
  state.phase = 'busy';
  state.actions = [];
  state.phaseHint = 'The Hollow stir in the fog.';
  refreshIntents(state);
  refresh();
  runTurns();
}

// ---------- Player phases ----------

function enterMovePhase(unit) {
  state.phase = 'move';
  state.moveTiles = reachableTiles(state.map, state.units, unit);
  state.rangeTiles = attackTiles(state.map, unit);
  state.blastTiles = null;
  state.pathPreview = null;
  state.pendingTargetId = null;
  state.phaseHint = unit.status.root
    ? unit.name + ' is rooted and cannot move. Choose an action.'
    : 'Move ' + unit.name + ' on blue tiles. Red shows weapon range from here.';
  previewBestTarget(unit);
  state.actions = [
    { id: 'stay', label: 'Stay and act', note: 'Attack, ability or tonic from here', primary: true },
    { id: 'wait', label: 'Wait', note: 'End this keeper turn' },
  ];
}

function enterActionPhase(unit) {
  state.phase = 'action';
  state.moveTiles = null;
  state.pathPreview = null;
  state.rangeTiles = attackTiles(state.map, unit);
  state.phaseHint = 'Choose how ' + unit.name + ' acts. Red tiles are in weapon range.';
  previewBestTarget(unit);
  const ab = unit.ability;
  state.actions = [
    { id: 'attack', label: 'Attack', note: unit.weapon, primary: true },
    { id: 'ability', label: ab.name, note: unit.cooldown > 0 ? 'Ready in ' + unit.cooldown + ' turns' : ab.note, disabled: unit.cooldown > 0 },
    { id: 'tonic', label: 'Tonic (' + state.tonics + ')', note: 'Heal self 10, ends turn', disabled: state.tonics <= 0 || unit.hp >= unit.maxHp },
    { id: 'wait', label: 'Wait', note: 'End this keeper turn' },
  ];
  // Undo is offered only before the keeper acts: back to the tile and
  // move budget the turn started with, nothing else is rewound.
  if (state.preMove && state.preMove.unitId === unit.id
      && (state.preMove.x !== unit.x || state.preMove.y !== unit.y)) {
    state.actions.push({ id: 'undo', label: 'Undo move, back to start of turn (U)', wide: true });
  }
  refresh();
}

function undoMove(unit) {
  if (!state.preMove || state.preMove.unitId !== unit.id) return;
  unit.x = state.preMove.x; unit.y = state.preMove.y;
  unit.drawX = unit.x; unit.drawY = unit.y;
  unit.movedTiles = 0;
  state.preMove = null;
  state.cursor = { x: unit.x, y: unit.y };
  logLine(unit.name + ' steps back and reconsiders.');
  enterMovePhase(unit);
  refresh();
}

function enterTargetPhase(kind) {
  const unit = current();
  state.phase = kind;
  state.pendingTargetId = null;
  state.pendingTile = null;
  if (kind === 'attack') {
    state.rangeTiles = attackTiles(state.map, unit);
    state.phaseHint = 'Pick a Hollow on a red tile. Click again to strike.';
  } else if (unit.kind === 'pyrekeeper') {
    state.rangeTiles = blastRangeTiles(unit);
    state.phaseHint = 'Aim Ember Burst: orange tiles burn. Click again to loose it.';
  } else if (unit.kind === 'longbow') {
    state.rangeTiles = attackTiles(state.map, unit, 1);
    state.phaseHint = 'Piercing Shot reaches range 4 and ignores forest cover.';
  } else if (unit.kind === 'mender') {
    state.rangeTiles = allyRangeTiles(unit, 2);
    state.phaseHint = 'Pick an ally to mend and cleanse.';
  } else {
    state.rangeTiles = attackTiles(state.map, unit);
    state.phaseHint = 'Pick an adjacent Hollow for Lance Rush.';
  }
  state.actions = [
    { id: 'confirm', label: 'Confirm', note: 'Or click the target again', primary: true, disabled: true },
    { id: 'back', label: 'Back', note: 'Choose another action' },
  ];
  refresh();
}

function blastRangeTiles(unit) {
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    if (Math.abs(x - unit.x) + Math.abs(y - unit.y) <= 3) tiles.push({ x, y });
  }
  return tiles;
}

function allyRangeTiles(unit, range) {
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    if (Math.abs(x - unit.x) + Math.abs(y - unit.y) <= range) tiles.push({ x, y });
  }
  return tiles;
}

function blastArea(cx, cy) {
  const tiles = [];
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    if (x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H) tiles.push({ x, y });
  }
  return tiles;
}

function setPreview(attacker, target, opts = {}, title = null) {
  const p = damagePreview(state, attacker, target, opts);
  state.preview = {
    ...p,
    title: title || (attacker.name + ' strikes ' + target.name),
    lethal: p.dmg >= target.hp,
    targetHp: target.hp,
    targetName: target.name,
    heal: false,
  };
  state.previewTargetId = target.id;
}

function previewBestTarget(unit) {
  const foes = state.units.filter((u) => u.alive && u.side !== unit.side && canAttack(state.map, unit, u));
  if (!foes.length) { state.preview = null; state.previewTargetId = null; return; }
  foes.sort((a, b) => a.hp - b.hp);
  setPreview(unit, foes[0]);
}

async function onAction(id) {
  const unit = current();
  if (!unit || state.busy) return;
  sfx.select();
  if (id === 'stay') enterActionPhase(unit);
  else if (id === 'wait') { logLine(unit.name + ' waits, watching the fog.'); endPlayerTurn(); }
  else if (id === 'attack') enterTargetPhase('attack');
  else if (id === 'ability') {
    if (unit.kind === 'warden') await useShieldWall(unit);
    else enterTargetPhase('ability');
  } else if (id === 'tonic') {
    state.tonics--;
    unit.hp = Math.min(unit.maxHp, unit.hp + 10);
    floater(unit, '+10', '#8fe3a0');
    logLine(unit.name + ' drinks a tonic and heals 10.');
    sfx.heal();
    refresh();
    await delay(400);
    endPlayerTurn();
  } else if (id === 'back') enterActionPhase(unit);
  else if (id === 'undo') undoMove(unit);
  else if (id === 'confirm') await confirmTarget();
}

async function useShieldWall(unit) {
  unit.cooldown = unit.ability.cooldown;
  unit.guardRounds = 2;
  for (const ally of state.units) {
    if (ally.alive && ally.side === 'watch' && dist(ally, unit) === 1) ally.guardRounds = 2;
  }
  floater(unit, 'SHIELD WALL', '#ffd28a');
  logLine(unit.name + ' raises Shield Wall over the line.');
  sfx.bell();
  refresh();
  await delay(450);
  endPlayerTurn();
}

async function confirmTarget() {
  const unit = current();
  if (state.phase === 'attack' && state.pendingTargetId) {
    const target = state.units.find((u) => u.id === state.pendingTargetId);
    if (target && target.alive) await strikeAndCounter(unit, target, {});
    finishAfterAction();
  } else if (state.phase === 'ability') {
    await resolveAbility(unit);
    finishAfterAction();
  }
}

function finishAfterAction() {
  if (checkMapEnd()) { refresh(); return; }
  endPlayerTurn();
}

async function resolveAbility(unit) {
  unit.cooldown = unit.ability.cooldown;
  if (unit.kind === 'pyrekeeper' && state.pendingTile) {
    sfx.fire();
    const area = blastArea(state.pendingTile.x, state.pendingTile.y);
    logLine(unit.name + ' looses Ember Burst.');
    for (const tile of area) {
      const victim = unitAt(state.units, tile.x, tile.y);
      if (!victim || victim.side !== 'hollow') continue;
      victim.hp -= 8;
      victim.flash = 1;
      if (victim.hp > 0) victim.status.burn = 2;
      else { victim.hp = 0; victim.alive = false; noteDeath(victim); }
      floater(victim, '-8 BURN', '#ffb26b');
      logLine('Ember Burst scorches ' + victim.name + ' for 8.');
    }
    await delay(550);
  } else if (unit.kind === 'mender' && state.pendingTargetId) {
    const ally = state.units.find((u) => u.id === state.pendingTargetId);
    const heal = 12 + (state.upgrades.mend ? 6 * state.upgrades.mend : 0);
    ally.hp = Math.min(ally.maxHp, ally.hp + heal);
    ally.status = {};
    floater(ally, '+' + heal, '#8fe3a0');
    logLine(unit.name + ' mends ' + ally.name + ' for ' + heal + ' and cleanses status.');
    sfx.heal();
    refresh();
    await delay(450);
  } else if (state.pendingTargetId) {
    const target = state.units.find((u) => u.id === state.pendingTargetId);
    if (!target || !target.alive) return;
    if (unit.kind === 'longbow') await strikeAndCounter(unit, target, { dmgBonus: 3, ignoreCover: true });
    if (unit.kind === 'rider') await strikeAndCounter(unit, target, { dmgBonus: 4, knockback: true });
  }
}

// One strike, its counterattack, boss cleave and reinforcement trigger.
async function strikeAndCounter(attacker, target, opts) {
  clearOverlays();
  state.actions = [];
  refresh();
  const result = resolveStrike(state, attacker, target, opts);
  playEvents(result.events);
  refresh();
  await delay(520);
  if (!target.alive) noteDeath(target);
  maybeReinforce(target);
  if (target.alive && result.preview.counter && canAttack(state.map, target, attacker)) {
    const back = resolveStrike(state, target, attacker, { dmgBonus: -Math.ceil(result.preview.dmg * 0.3), noCounter: true });
    for (const e of back.events) e.log = 'Counter: ' + e.log;
    playEvents(back.events);
    refresh();
    await delay(520);
    if (!attacker.alive) noteDeath(attacker);
  }
  if (attacker.kind === 'captain' && attacker.alive) {
    for (const foe of state.units.filter((u) => u.alive && u.side === 'watch' && u !== target && dist(u, attacker) === 1)) {
      foe.hp -= 6; foe.flash = 1;
      floater(foe, 'CLEAVE -6', '#ff7a6b');
      logLine('The Captain cleaves ' + foe.name + ' for 6.');
      if (foe.hp <= 0) { foe.hp = 0; foe.alive = false; noteDeath(foe); }
    }
    refresh();
    await delay(400);
  }
}

function playEvents(events) {
  for (const e of events) {
    logLine(e.log);
    floater(e.unit, e.text, e.type === 'miss' ? '#c9d6e8' : e.type === 'crit' ? '#ffd28a' : '#ffffff');
    if (e.type === 'hit') sfx.hit();
    if (e.type === 'crit') sfx.crit();
    if (e.type === 'miss') sfx.miss();
  }
}

function maybeReinforce(unit) {
  if (unit.kind !== 'captain' || state.bossReinforced || !state.map.reinforcements) return;
  if (unit.alive && unit.hp > unit.maxHp / 2) return;
  state.bossReinforced = true;
  for (const [kind, x, y] of state.map.reinforcements) {
    if (unitAt(state.units, x, y)) continue;
    const fresh = makeUnit(kind, x, y);
    state.units.push(fresh);
    state.order.push(fresh.id);
    floater(fresh, 'REINFORCEMENT', '#ff7a6b');
  }
  logLine('The Captain bellows: Hollow reinforcements climb from the fog.');
  showBanner('Reinforcements!', 1100);
  refreshIntents(state);
}

// ---------- Enemy phase ----------

async function enemyTurn(enemy) {
  state.phase = 'enemy';
  state.actions = [];
  clearOverlays();
  state.phaseHint = enemy.name + ' acts. Its badge showed the target.';
  state.rangeTiles = attackTiles(state.map, enemy);
  refresh();
  await delay(380);
  const plan = planEnemyTurn(state, enemy);
  await moveAlongPath(enemy, plan.path);
  if (plan.type === 'attack' && plan.target && plan.target.alive && canAttack(state.map, enemy, plan.target)) {
    await strikeAndCounter(enemy, plan.target, {});
  } else {
    logLine(enemy.name + ' advances through the fog.');
  }
  if (enemy.rootedThisTurn) delete enemy.status.root;
  clearOverlays();
  refreshIntents(state);
  refresh();
}

async function moveAlongPath(unit, path) {
  if (!path || path.length < 2) { unit.movedTiles = 0; return; }
  unit.movedTiles = path.length - 1;
  for (const step of path.slice(1)) {
    const fromX = unit.drawX, fromY = unit.drawY;
    unit.x = step.x; unit.y = step.y;
    const frames = state.fast || state.reducedMotion ? 1 : 7;
    for (let i = 1; i <= frames; i++) {
      unit.drawX = fromX + (step.x - fromX) * (i / frames);
      unit.drawY = fromY + (step.y - fromY) * (i / frames);
      await delay(16);
    }
    unit.drawX = step.x; unit.drawY = step.y;
  }
  sfx.move();
}

// ---------- Map end, draft, campaign end ----------

function checkMapEnd() {
  if (state.screen !== 'battle') return true;
  const watchAlive = state.units.some((u) => u.alive && u.side === 'watch');
  const hollowAlive = state.units.some((u) => u.alive && u.side === 'hollow');
  if (!watchAlive) { endCampaign(false); return true; }
  if (!hollowAlive) {
    state.stats.maps++;
    if (state.mapIndex >= 2) endCampaign(true);
    else openDraft();
    return true;
  }
  return false;
}

function openDraft() {
  state.screen = 'draft';
  state.phase = 'draft';
  clearOverlays();
  state.actions = [];
  sfx.draft();
  const pool = [...UPGRADES];
  const choices = [];
  while (choices.length < 3) choices.push(pool.splice(Math.floor(state.rng() * pool.length), 1)[0]);
  refresh();
  showDraft(state, choices, (choice) => {
    applyDraftChoice(choice);
    const squad = state.units.filter((u) => u.side === 'watch');
    for (const u of squad) {
      if (!u.alive) { u.alive = true; u.hp = Math.ceil(u.maxHp / 2); }
      else u.hp = Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp / 3));
    }
    state.screen = 'battle';
    startMap(state.mapIndex + 1, squad);
    showBanner(state.map.name, 1200);
    sfx.bell();
    refresh();
    runTurns();
  });
}

function applyDraftChoice(choice) {
  state.upgrades[choice.id] = (state.upgrades[choice.id] || 0) + 1;
  const squad = state.units.filter((u) => u.side === 'watch');
  if (choice.id === 'vigor') squad.forEach((u) => { u.maxHp += 4; u.hp += 4; });
  if (choice.id === 'edge') squad.forEach((u) => { u.atk += 1; });
  if (choice.id === 'boots') squad.forEach((u) => { u.move += 1; });
  if (choice.id === 'aim') squad.forEach((u) => { u.hit += 8; });
  if (choice.id === 'farshot') squad.forEach((u) => { if (u.kind === 'longbow') u.rangeMax += 1; });
  if (choice.id === 'aegis') squad.forEach((u) => { if (u.kind === 'warden') u.def += 2; });
  if (choice.id === 'tonics') {
    state.tonics += 2;
    squad.forEach((u) => { if (u.alive) u.hp = Math.min(u.maxHp, u.hp + 8); });
  }
  logLine('Drafted ' + choice.name + '.');
}

function endCampaign(won) {
  state.screen = 'over';
  state.phase = 'over';
  clearOverlays();
  state.actions = [];
  const grade = campaignGrade(state.stats);
  logLine(won ? 'The watch holds. Grade ' + grade + '.' : 'The watch falls.');
  refresh();
  showEnding(state, won, grade, () => {
    newCampaign(state.seed + 1);
    startBattle();
  });
}

// ---------- Input ----------

function tileFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * BOARD_W);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * BOARD_H);
  return { x: Math.max(0, Math.min(BOARD_W - 1, x)), y: Math.max(0, Math.min(BOARD_H - 1, y)) };
}

function hoverTile(x, y) {
  state.cursor = { x, y };
  const unit = current();
  const hovered = unitAt(state.units, x, y);
  if (hovered) state.inspectId = hovered.id;
  if (!unit || state.busy || state.screen !== 'battle') { refresh(); return; }
  if (state.phase === 'move' && state.moveTiles) {
    const node = state.moveTiles.get(key(x, y));
    state.pathPreview = node ? node.path : null;
  }
  if ((state.phase === 'attack' || state.phase === 'move' || state.phase === 'action')
      && hovered && hovered.side === 'hollow' && canAttack(state.map, unit, hovered, state.phase === 'ability' ? 1 : 0)) {
    setPreview(unit, hovered);
  }
  if (state.phase === 'ability' && unit.kind === 'pyrekeeper') {
    state.blastTiles = blastArea(x, y);
    const victims = state.blastTiles.map((t) => unitAt(state.units, t.x, t.y)).filter((u) => u && u.side === 'hollow');
    state.preview = {
      title: 'Ember Burst catches ' + victims.length + ' Hollow',
      dmg: 8, hit: 100, crit: 0, counter: null,
      lethal: victims.some((v) => v.hp <= 8),
      targetHp: victims.length ? victims[0].hp : null,
      targetName: victims.length ? victims[0].name : null,
      heal: false,
      mods: ['Sets every caught Hollow burning for 2 rounds'],
    };
    state.previewTargetId = victims.length ? victims[0].id : null;
  }
  refresh();
}

async function clickTile(x, y) {
  if (state.screen !== 'battle' || state.busy) return;
  const unit = current();
  if (!unit || unit.side !== 'watch') return;
  hoverTile(x, y);
  const clicked = unitAt(state.units, x, y);

  if (state.phase === 'move') {
    if (x === unit.x && y === unit.y) { enterActionPhase(unit); return; }
    const node = state.moveTiles && state.moveTiles.get(key(x, y));
    if (node && !clicked) {
      state.preMove = { unitId: unit.id, x: unit.x, y: unit.y };
      state.busy = true;
      state.moveTiles = null; state.pathPreview = null;
      await moveAlongPath(unit, node.path);
      state.busy = false;
      logLine(unit.name + ' moves ' + unit.movedTiles + ' tiles.');
      enterActionPhase(unit);
    }
    return;
  }

  if (state.phase === 'attack' || state.phase === 'ability') {
    await pickTarget(x, y, clicked);
  }
}

async function pickTarget(x, y, clicked) {
  const unit = current();
  const inRange = (state.rangeTiles || []).some((t) => t.x === x && t.y === y);
  if (!inRange) return;

  if (state.phase === 'ability' && unit.kind === 'pyrekeeper') {
    if (state.pendingTile && state.pendingTile.x === x && state.pendingTile.y === y) {
      await confirmTarget();
    } else {
      state.pendingTile = { x, y };
      state.blastTiles = blastArea(x, y);
      state.actions[0].disabled = false;
      sfx.select();
      refresh();
    }
    return;
  }
  if (!clicked) return;
  const wantsAlly = state.phase === 'ability' && unit.kind === 'mender';
  if (wantsAlly ? clicked.side !== 'watch' : clicked.side !== 'hollow') return;
  if (state.pendingTargetId === clicked.id) { await confirmTarget(); return; }
  state.pendingTargetId = clicked.id;
  state.actions[0].disabled = false;
  if (wantsAlly) {
    const heal = 12 + (state.upgrades.mend ? 6 * state.upgrades.mend : 0);
    state.preview = {
      title: 'Mend ' + clicked.name + ': heal ' + heal + ', cleanse status',
      dmg: heal, hit: 100, crit: 0, counter: null,
      lethal: false, targetHp: clicked.hp, targetName: clicked.name, heal: true,
      mods: ['Removes burn, poison and root'],
    };
    state.previewTargetId = clicked.id;
  } else if (unit.kind === 'longbow' && state.phase === 'ability') {
    setPreview(unit, clicked, { dmgBonus: 3, ignoreCover: true }, 'Piercing Shot: ' + clicked.name);
  } else if (unit.kind === 'rider' && state.phase === 'ability') {
    setPreview(unit, clicked, { dmgBonus: 4, knockback: true }, 'Lance Rush: ' + clicked.name);
  } else {
    setPreview(unit, clicked);
  }
  sfx.select();
  refresh();
}

canvas.addEventListener('mousemove', (e) => { const t = tileFromEvent(e); hoverTile(t.x, t.y); });
canvas.addEventListener('click', (e) => { const t = tileFromEvent(e); clickTile(t.x, t.y); });

document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (state.screen === 'title' && (k === 'enter' || k === ' ')) { startBattle(); return; }
  if (state.screen !== 'battle') return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    e.preventDefault();
    hoverTile(
      Math.max(0, Math.min(BOARD_W - 1, state.cursor.x + moves[k][0])),
      Math.max(0, Math.min(BOARD_H - 1, state.cursor.y + moves[k][1])),
    );
  } else if (k === 'enter') {
    e.preventDefault();
    clickTile(state.cursor.x, state.cursor.y);
  } else if (k === 'escape') {
    if (state.phase === 'attack' || state.phase === 'ability') enterActionPhase(current());
    else if (state.phase === 'action') undoMove(current());
  } else if (k === 'u') {
    if (state.phase === 'action' && !state.busy) undoMove(current());
  } else if (k === 'tab') {
    e.preventDefault();
    const alive = state.units.filter((u) => u.alive);
    const idx = alive.findIndex((u) => u.id === state.inspectId);
    const next = alive[(idx + 1) % alive.length];
    state.inspectId = next.id;
    state.cursor = { x: next.x, y: next.y };
    refresh();
  } else if (k === ' ') {
    e.preventDefault();
    if (!state.busy && current() && current().side === 'watch') onAction('wait');
  }
});

document.getElementById('btn-start').addEventListener('click', startBattle);
document.getElementById('btn-restart').addEventListener('click', () => {
  document.getElementById('overlay-screen').hidden = true;
  newCampaign(state.seed);
  startBattle();
});
document.getElementById('btn-sound').addEventListener('click', (e) => {
  setSoundEnabled(!soundEnabled());
  e.currentTarget.textContent = soundEnabled() ? 'Sound on' : 'Sound off';
});

// ---------- Render loop ----------

function frame(timeMs) {
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.04);
  state.floaters = state.floaters.filter((f) => timeMs - f.born < 1150);
  drawBoard(ctx, state, state.frozen ? 900 : timeMs);
  requestAnimationFrame(frame);
}

// ---------- Boot, screenshot staging, autotest ----------

const api = {
  state, startMap, newCampaign, enterMovePhase, enterActionPhase, enterTargetPhase, checkMapEnd,
  setPreview, refresh, logLine, showBanner, hideBanner, clearOverlays,
  setCurrent(unit) {
    state.currentId = unit.id;
    state.inspectId = unit.id;
    state.turnIdx = state.order.indexOf(unit.id);
    state.cursor = { x: unit.x, y: unit.y };
  },
};

function boot() {
  const seed = Number(params.get('seed')) || 20261213;
  newCampaign(seed);
  state.screen = 'battle';
  const shot = params.get('shot');
  if (shot) {
    state.frozen = true;
    stageShot(api, shot);
  } else if (params.get('autotest')) {
    state.fast = true;
    startBattle();
    runAutotest();
  } else {
    state.screen = 'title';
    document.getElementById('title-screen').hidden = false;
    // Backdrop: first keeper selected with move and range overlays showing.
    const first = state.units.find((u) => u.kind === 'rider');
    api.setCurrent(first);
    enterMovePhase(first);
  }
  refresh();
  requestAnimationFrame(frame);
  // Screenshot drivers poll this once the staged scene is on screen.
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
}

// Scripted playtest: drives real input paths until round 3 or a map change.
async function runAutotest() {
  const result = { steps: 0, roundsSeen: new Set(), actions: [] };
  for (let i = 0; i < 220; i++) {
    await delay(30);
    result.steps++;
    result.roundsSeen.add(state.mapIndex + ':' + state.round);
    if (state.screen === 'draft') {
      document.querySelector('[data-pick="0"]')?.click();
      result.actions.push('draft-pick');
      continue;
    }
    if (state.screen === 'over') break;
    const unit = current();
    if (!unit || unit.side !== 'watch' || state.busy) continue;
    if (state.round >= 3 && state.mapIndex === 0) break;
    if (state.phase === 'move') {
      const foes = state.units.filter((u) => u.alive && u.side === 'hollow');
      let bestNode = null, bestScore = Infinity;
      for (const node of state.moveTiles.values()) {
        const occupied = unitAt(state.units, node.x, node.y);
        if (occupied && occupied !== unit) continue;
        const d = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
        const inRange = foes.some((f) => {
          const dd = Math.abs(f.x - node.x) + Math.abs(f.y - node.y);
          return dd >= unit.rangeMin && dd <= unit.rangeMax;
        });
        const score = d - (inRange ? 10 : 0);
        if (score < bestScore) { bestScore = score; bestNode = node; }
      }
      if (bestNode && (bestNode.x !== unit.x || bestNode.y !== unit.y)) {
        result.actions.push(unit.name + ' move');
        await clickTile(bestNode.x, bestNode.y);
      } else {
        await onAction('stay');
      }
    } else if (state.phase === 'action') {
      const foe = state.units.find((u) => u.alive && u.side === 'hollow' && canAttack(state.map, unit, u));
      if (foe) {
        result.actions.push(unit.name + ' attack ' + foe.name);
        await onAction('attack');
        await clickTile(foe.x, foe.y);
        await clickTile(foe.x, foe.y);
      } else {
        result.actions.push(unit.name + ' wait');
        await onAction('wait');
      }
    }
  }
  const div = document.createElement('div');
  div.id = 'autotest-result';
  div.textContent = JSON.stringify({
    screen: state.screen, map: state.mapIndex + 1, round: state.round,
    watchAlive: state.units.filter((u) => u.alive && u.side === 'watch').length,
    hollowAlive: state.units.filter((u) => u.alive && u.side === 'hollow').length,
    roundsSeen: [...result.roundsSeen], actions: result.actions.slice(0, 24),
    logTail: state.log.slice(-6), errors: state.errors,
  });
  document.body.appendChild(div);
}

window.__emberwatch = api;
boot();
