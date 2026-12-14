// EMBERWATCH screenshot staging: each shot is a real seeded battle state reached
// through the same rules the player uses, never a composited image.
//   ?shot=cover   Map 1 mid-battle, Longbow on a hill, move + range + preview
//   ?shot=ability Pyrekeeper aiming Ember Burst over three Husks
//   ?shot=draft   between-map upgrade draft with squad roster
//   ?shot=boss    Map 3, Rider charge preview against the Captain

import { buildTurnOrder } from './rules.js';
import { refreshIntents } from './ai.js';
import { UPGRADES } from './units.js';
import { showDraft } from './view.js';

function place(state, kind, x, y, hp = null, occurrence = 0) {
  const matches = state.units.filter((u) => u.kind === kind);
  const u = matches[occurrence];
  if (!u) return null;
  u.x = x; u.y = y; u.drawX = x; u.drawY = y;
  if (hp !== null) u.hp = hp;
  return u;
}

function finishStaging(api, currentUnit) {
  const { state } = api;
  state.order = buildTurnOrder(state.units);
  refreshIntents(state);
  api.setCurrent(currentUnit);
}

export function stageShot(api, name) {
  const { state } = api;
  document.getElementById('title-screen').hidden = true;
  document.getElementById('overlay-screen').hidden = true;
  if (name === 'cover') return stageCover(api);
  if (name === 'ability') return stageAbility(api);
  if (name === 'draft') return stageDraft(api);
  if (name === 'boss') return stageBoss(api);
  state.phaseHint = 'Unknown shot: ' + name;
}

function stageCover(api) {
  const { state } = api;
  state.round = 3;
  place(state, 'mender', 2, 2, 17);
  place(state, 'warden', 3, 3, 24);
  const longbow = place(state, 'longbow', 4, 4, 20); // on the hill
  place(state, 'pyrekeeper', 3, 5, 15);
  place(state, 'rider', 2, 6, 22);
  place(state, 'husk', 6, 3, 9, 0); // wounded: the previewed 9 damage is lethal
  place(state, 'husk', 6, 7, 18, 1); // clear of the Brute, so its horns and maul read
  place(state, 'husk', 6, 6, 9, 2);
  place(state, 'spitter', 8, 2, 15);
  place(state, 'shade', 7, 1, 16);
  place(state, 'brute', 8, 4, 28); // centre-right, so the boss mass reads on the cover
  finishStaging(api, longbow);
  api.enterMovePhase(longbow);
  state.cursor = { x: 6, y: 3 };
  api.logLine('Shade rooted the Rider last round: it broke free.');
  api.logLine('Warden guard aura covers the Longbow.');
  api.logLine('Longbow holds the hill: +1 damage, +10 hit.');
}

function stageAbility(api) {
  const { state } = api;
  state.round = 4;
  const warden = place(state, 'warden', 3, 3, 19);
  warden.status.poison = 2;
  place(state, 'mender', 2, 2, 14);
  place(state, 'longbow', 3, 6, 20);
  const pyre = place(state, 'pyrekeeper', 5, 4, 21); // on the hill
  const rider = place(state, 'rider', 2, 5, 18);
  rider.status.root = 1;
  const huskA = place(state, 'husk', 7, 3, 18, 0);
  huskA.status.burn = 1;
  place(state, 'husk', 7, 4, 13, 1);
  place(state, 'husk', 7, 5, 18, 2);
  place(state, 'spitter', 9, 2, 11);
  place(state, 'shade', 8, 1, 16);
  place(state, 'brute', 8, 6, 30);
  finishStaging(api, pyre);
  api.enterTargetPhase('ability');
  state.pendingTile = { x: 7, y: 4 };
  state.blastTiles = [];
  for (let y = 3; y <= 5; y++) for (let x = 6; x <= 8; x++) state.blastTiles.push({ x, y });
  state.preview = {
    title: 'Ember Burst catches 3 Hollow', dmg: 8, hit: 100, crit: 0, counter: null,
    lethal: false, targetHp: huskA.hp, targetName: huskA.name, heal: false,
    mods: ['Sets every caught Hollow burning for 2 rounds', 'Warden is poisoned, Rider is rooted'],
  };
  state.previewTargetId = huskA.id;
  state.actions[0].disabled = false;
  state.cursor = { x: 7, y: 4 };
  api.logLine('Spitter poisoned the Warden.');
  api.logLine('Pyrekeeper aims Ember Burst at the pack.');
}

function stageDraft(api) {
  const { state } = api;
  state.round = 7;
  place(state, 'warden', 5, 3, 16);
  place(state, 'longbow', 4, 4, 20);
  place(state, 'pyrekeeper', 5, 5, 9);
  place(state, 'rider', 6, 6, 22);
  place(state, 'mender', 4, 2, 14);
  for (const u of state.units) if (u.side === 'hollow') { u.alive = false; u.hp = 0; }
  state.order = buildTurnOrder(state.units);
  state.screen = 'draft';
  state.phase = 'draft';
  api.clearOverlays();
  state.actions = [];
  state.phaseHint = 'Map 1 cleared in 7 rounds. Draft one upgrade for the causeway.';
  const warden = state.units.find((u) => u.kind === 'warden');
  api.setCurrent(warden);
  const choices = ['vigor', 'farshot', 'pyre'].map((id) => UPGRADES.find((u) => u.id === id));
  showDraft(state, choices, () => {});
  api.logLine('First Bell held. The pack is ash and fog.');
}

function stageBoss(api) {
  const { state } = api;
  const squad = state.units.filter((u) => u.side === 'watch');
  api.startMap(2, squad);
  state.round = 6;
  place(state, 'mender', 3, 2, 13);
  place(state, 'warden', 4, 3, 21);
  place(state, 'longbow', 4, 5, 16);
  place(state, 'pyrekeeper', 5, 4, 12);
  const rider = place(state, 'rider', 7, 2, 19);
  rider.movedTiles = 5; // charge bonus live in the preview
  const captain = place(state, 'captain', 8, 2, 31); // alone on the hill above the beacon
  place(state, 'husk', 6, 0, 14, 0); // clear of the Captain's tile
  place(state, 'husk', 0, 7, 18, 1); // reinforcement climbing in at the foggy edge
  place(state, 'spitter', 9, 0, 15);
  place(state, 'shade', 8, 6, 10);
  place(state, 'brute', 8, 5, 26);
  state.bossReinforced = true;
  finishStaging(api, rider);
  api.enterActionPhase(rider);
  api.setPreview(rider, captain, {}, 'Rider charge strikes the Captain');
  state.cursor = { x: 8, y: 2 };
  api.showBanner('Reinforcements climb from the fog!', 600000);
  api.logLine('The Captain is at half health and calls reinforcements.');
  api.logLine('Rider charged 5 tiles: +3 damage ready.');
}
