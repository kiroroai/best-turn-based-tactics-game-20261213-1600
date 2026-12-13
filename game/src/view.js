// EMBERWATCH HUD: objective banner, turn-order strip, unit card, damage preview
// panel with big numbers, action buttons, one intent line, draft and endings.
// The panel stays narrow on purpose; the board carries the detail (intent
// badges, HP bars), so no battle log or intent list competes with it.

import { STATUS_INFO } from './units.js';
import { intentLines } from './ai.js';
import { terrainInfo } from './maps.js';

const $ = (id) => document.getElementById(id);

// Hand-drawn class and upgrade icons: each one is the thing itself (the
// Warden's shield, the Longbow's arrow, the Captain's crown), never a
// generic glyph. Stroke icons inherit currentColor from their chip.
const ICON_PATHS = {
  warden: '<path d="M12 3l7 2.5V11c0 5-3 8.4-7 10-4-1.6-7-5-7-10V5.5z"/><path d="M12 7c1.8 2 2.6 3.4 2.6 5a2.7 2.7 0 1 1-5.2 0c0-1.6.8-3 2.6-5z"/>',
  longbow: '<path d="M6 3c5 3.5 5 14.5 0 18"/><path d="M6 3l13 9L6 21"/><path d="M4 12h15"/><path d="M15 8l5 4-5 4"/>',
  pyrekeeper: '<path d="M12 2.5c2.8 3.6 5.5 6.4 5.5 10.2a5.6 5.6 0 1 1-11 0C6.5 8.9 9.2 6.1 12 2.5z"/><path d="M12 21.5a3 3 0 0 1-3-3c0-1.8 1.2-3 3-4.8 1.8 1.8 3 3 3 4.8a3 3 0 0 1-3 3z"/>',
  rider: '<path d="M4 20L17 5"/><path d="M17 5l3.5-2L19 7z"/><path d="M5 15c2.5.4 4.5 2 5.2 4.6C7.6 19.4 5.6 17.8 5 15z"/>',
  mender: '<path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z"/>',
  husk: '<path d="M5 21c0-6 1.5-10 4-13M12 21c0-7 .5-12 1-16M19 21c0-6-1.5-10-4-13"/><circle cx="9.5" cy="6" r="2.2"/><circle cx="13.5" cy="4" r="2.2"/><circle cx="16" cy="7" r="2"/>',
  spitter: '<path d="M12 3c3.4 4.4 6 7.8 6 11.2a6 6 0 1 1-12 0C6 10.8 8.6 7.4 12 3z"/><circle cx="9.6" cy="14.6" r="1.5"/><circle cx="14" cy="17" r="1.1"/>',
  brute: '<path d="M5 4c-1.5 4 .5 7.5 4 9M19 4c1.5 4-.5 7.5-4 9"/><rect x="8.5" y="10" width="7" height="11" rx="1.5"/><path d="M8.5 15h7"/>',
  shade: '<path d="M12 3c4.5 0 7.5 3.4 7.5 8l-2.5-2.2L14.5 11 12 8.8 9.5 11 7 8.8 4.5 11C4.5 6.4 7.5 3 12 3z"/><circle cx="9" cy="14.5" r="1.3"/><circle cx="15" cy="14.5" r="1.3"/><path d="M7 21l3-4M17 21l-3-4"/>',
  captain: '<path d="M3.5 19L2.5 7l6 4.5L12 4l3.5 7.5 6-4.5-1 12z"/><path d="M4 21.5h16"/><circle cx="12" cy="15.5" r="1.8"/>',
  move: '<path d="M4 18c4-1 6-4 6.5-8L14 6l4 3-2.5 4c-2 3.4-6 5.4-11.5 5z"/><path d="M4 21h16"/>',
  attack: '<path d="M5 19L16.5 7.5"/><path d="M14 4l6 6-3.5.5L14 8z"/><path d="M4 15l5 5M7 20l-3 1 1-3"/>',
  defence: '<path d="M12 3l7 2.5V11c0 5-3 8.4-7 10-4-1.6-7-5-7-10V5.5z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>',
  speed: '<path d="M4 6l6 6-6 6M11 6l6 6-6 6"/>',
};

function icon(name, cls) {
  return '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
    + ' stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + (ICON_PATHS[name] || '') + '</svg>';
}

// Upgrade card art: bigger, filled, one picture per upgrade id.
const UPGRADE_ART = {
  vigor: '<path d="M50 8l30 11v22c0 21-13 35-30 43C33 76 20 62 20 41V19z" fill="#c7500d"/><path d="M50 66s-17-10.4-17-22.4C33 36.8 38.4 32 44 32c2.8 0 5 1.4 6 3.4C51 33.4 53.2 32 56 32c5.6 0 11 4.8 11 11.6C67 55.6 50 66 50 66z" fill="#f2e3c2"/>',
  edge: '<path d="M22 78L66 34" stroke="#5a5148" stroke-width="9" stroke-linecap="round"/><path d="M58 12l30 30-14 2-14-14z" fill="#d9dee6"/><path d="M18 62l20 20M14 84l-6 6 8-2z" stroke="#c7500d" stroke-width="8" stroke-linecap="round"/>',
  boots: '<path d="M34 10v34l26 14c7 3.8 10 8 10 13v7H30V10z" fill="#7a5a36"/><path d="M26 78h48v9H26z" fill="#543d22"/><path d="M34 24h10M34 36h10" stroke="#f2e3c2" stroke-width="5" stroke-linecap="round"/>',
  aim: '<circle cx="50" cy="50" r="38" fill="none" stroke="#c7500d" stroke-width="9"/><circle cx="50" cy="50" r="23" fill="none" stroke="#8a6a42" stroke-width="8"/><circle cx="50" cy="50" r="8" fill="#c7500d"/><path d="M50 50L84 16" stroke="#241a0e" stroke-width="6" stroke-linecap="round"/><path d="M84 16l-13 1 8 9z" fill="#ff7a26"/>',
  farshot: '<path d="M28 8c20 16 20 68 0 84" fill="none" stroke="#7a5a36" stroke-width="9" stroke-linecap="round"/><path d="M28 8l58 42-58 42" fill="none" stroke="#8a6a42" stroke-width="4"/><path d="M14 50h66" stroke="#241a0e" stroke-width="6" stroke-linecap="round"/><path d="M80 50l-16-9v18z" fill="#ff7a26"/><path d="M14 50l-8-9 13 3M14 50l-8 9 13-3" fill="#c7500d"/>',
  aegis: '<path d="M50 6l32 12v24c0 22-14 37-32 45C32 79 18 64 18 42V18z" fill="#5a5148"/><path d="M50 16l22 8.4V42c0 16-9.6 27.4-22 34-12.4-6.6-22-18-22-34V24.4z" fill="#776c5c"/><path d="M50 30c6 7.6 9.4 12.6 9.4 18.4a9.6 9.6 0 1 1-18.8 0C40.6 42.6 44 37.6 50 30z" fill="#ff7a26"/>',
  tonics: '<rect x="22" y="34" width="56" height="46" rx="8" fill="#f2e3c2" stroke="#8a6a42" stroke-width="5"/><path d="M36 34v-8a14 14 0 0 1 28 0v8" fill="none" stroke="#8a6a42" stroke-width="7"/><path d="M44 46h12v9h9v12h-9v9H44v-9h-9V55h9z" fill="#e23b2e"/>',
  pyre: '<path d="M50 6c13 17 26 29 26 47a26 26 0 1 1-52 0C24 35 37 23 50 6z" fill="#c7500d"/><path d="M50 34c7.6 9.6 14 16.4 14 26.4a14 14 0 1 1-28 0C36 50.4 42.4 43.6 50 34z" fill="#ff7a26"/><circle cx="50" cy="64" r="7" fill="#ffd28a"/>',
  mend: '<path d="M40 12h20v28h28v20H60v28H40V60H12V40h28z" fill="#57b368"/><path d="M66 78c10-2 16-9 17-20-10 1-17 7-19 16" fill="#2e6b4a"/>',
};

const UPGRADE_BAND = {
  vigor: '#7a2c08', edge: '#35353e', boots: '#3a2812', aim: '#543d22',
  farshot: '#173d28', aegis: '#35353e', tonics: '#6e241c', pyre: '#7a2c08', mend: '#173d28',
};

export function renderHud(state, handlers) {
  renderObjective(state);
  renderTurnStrip(state);
  renderUnitCard(state);
  renderPreview(state);
  renderActions(state, handlers);
  renderIntent(state);
}

function renderObjective(state) {
  $('campaign-line').textContent = 'Map ' + (state.mapIndex + 1) + ' of 3: ' + state.map.name;
  $('objective-text').textContent = state.map.objective;
  let sub = 'Round ' + state.round;
  if (state.map.fogTurns) sub += ' / fog in ' + Math.max(0, state.map.fogTurns - state.round + 1);
  $('objective-sub').textContent = sub;
  document.querySelectorAll('.rail-map').forEach((el, i) => {
    el.className = 'rail-map' + (i === state.mapIndex ? ' current' : i < state.mapIndex ? ' done' : '');
  });
}

function renderTurnStrip(state) {
  const strip = $('turn-strip');
  strip.innerHTML = '';
  const byId = new Map(state.units.map((u) => [u.id, u]));
  state.order.forEach((id, i) => {
    const u = byId.get(id);
    if (!u) return;
    const li = document.createElement('li');
    li.className = 'turn-chip ' + u.side
      + (id === state.currentId ? ' current' : '')
      + (!u.alive ? ' dead' : i < state.turnIdx ? ' done' : '');
    li.title = u.name + ' ' + u.hp + '/' + u.maxHp + ' HP';
    li.innerHTML = '<span class="chip-initial">' + u.initial + '</span>'
      + '<span class="chip-name">' + u.name.split(' ')[0] + '</span>'
      + '<span class="chip-hp"><i style="width:' + Math.max(0, (u.hp / u.maxHp) * 100) + '%"></i></span>';
    strip.appendChild(li);
  });
}

function statusTags(u) {
  const tags = Object.keys(u.status).filter((k) => u.status[k] > 0)
    .map((k) => '<span class="status-tag">' + STATUS_INFO[k].label + ' ' + u.status[k] + '</span>');
  if (u.guardRounds > 0) tags.push('<span class="status-tag">Shield Wall ' + u.guardRounds + '</span>');
  return tags.join('');
}

// The ground under the inspected unit and what it does, in plain words.
function terrainLine(state, u) {
  const info = terrainInfo(state.map, u.x, u.y);
  const effect = info.cover ? 'attackers -20 hit, -1 damage'
    : info.high ? '+1 damage, +10 hit from here'
      : info.beacon ? 'heals neighbours each round'
        : info.blocksSight ? 'blocks sight and movement'
          : info.moveCost === Infinity ? 'impassable'
            : info.name === 'Causeway bridge' ? 'the only dry crossing'
              : 'open ground, no bonus';
  return 'Ground: <b>' + info.name + '</b>, ' + effect + '.';
}

function renderUnitCard(state) {
  const u = state.units.find((v) => v.id === state.inspectId) || state.units.find((v) => v.id === state.currentId);
  const card = $('unit-card');
  if (!u) { card.innerHTML = ''; return; }
  const frac = Math.max(0, u.hp / u.maxHp);
  card.innerHTML =
    '<div class="unit-head"><div class="unit-badge ' + u.side + '">' + u.initial + '</div>'
    + '<div><h2>' + u.name + '</h2><p class="unit-sub">' + u.weapon
    + ' · range ' + u.rangeMin + (u.rangeMax > u.rangeMin ? ' to ' + u.rangeMax : '') + '</p></div>'
    + '<div class="unit-class-icon ' + u.side + '" title="' + u.name + '">' + icon(u.kind, 'class-svg') + '</div></div>'
    + '<div class="hp-row"><div class="hp-bar"><i class="' + (frac <= 0.35 ? 'low' : '')
    + '" style="width:' + frac * 100 + '%"></i></div>'
    + '<span class="hp-num">' + u.hp + ' / ' + u.maxHp + ' HP</span></div>'
    + '<div class="stat-row">'
    + '<span class="stat">' + icon('move', 'stat-svg') + 'Move <b>' + u.move + '</b></span>'
    + '<span class="stat">' + icon('attack', 'stat-svg') + 'Attack <b>' + u.atk + '</b></span>'
    + '<span class="stat">' + icon('defence', 'stat-svg') + 'Defence <b>' + u.def + '</b></span>'
    + '<span class="stat">' + icon('speed', 'stat-svg') + 'Speed <b>' + u.speed + '</b></span>'
    + statusTags(u)
    + '</div>'
    + '<p class="unit-trait">' + u.trait + '</p>'
    + '<p class="terrain-line">' + terrainLine(state, u) + '</p>';
}

function renderPreview(state) {
  const card = $('preview-card');
  const p = state.preview;
  if (!p) {
    card.innerHTML = '<div class="preview-motif" aria-hidden="true"></div>'
      + '<h3>Damage preview</h3><p class="preview-empty">'
      + (state.phaseHint || 'Select a keeper, move on blue tiles, then strike on red.')
      + '</p>';
    return;
  }
  const counter = p.counter
    ? '<div class="preview-num counter"><span class="pn-label">COUNTER</span><span class="pn-value">'
      + p.counter.dmg + '</span><span class="pn-label">' + p.counter.hit + '% to hit back</span></div>'
    : '<div class="preview-num counter"><span class="pn-label">COUNTER</span><span class="pn-value">0</span>'
      + '<span class="pn-label">no counter</span></div>';
  const shortName = (p.targetName || 'target').replace(' of the Hollow', '');
  const verdict = p.heal
    ? '<p class="preview-verdict heal">Mends ' + p.dmg + ' HP, cleanses status</p>'
    : p.lethal
      ? '<p class="preview-verdict lethal">LETHAL: ends the ' + shortName
        + ' (' + p.targetHp + ' HP)</p>'
      : p.targetHp != null
        ? '<p class="preview-verdict">Leaves the ' + shortName
          + ' on ' + Math.max(0, p.targetHp - p.dmg) + ' of ' + p.targetHp + ' HP</p>'
        : '';
  card.innerHTML = '<div class="preview-motif" aria-hidden="true"></div>'
    + '<h3>' + p.title + '</h3>'
    + '<div class="preview-nums">'
    + '<div class="preview-num"><span class="pn-label">' + (p.heal ? 'HEAL' : 'DAMAGE') + '</span><span class="pn-value">' + p.dmg + '</span></div>'
    + '<div class="preview-num"><span class="pn-label">HIT</span><span class="pn-value">' + p.hit + '%</span></div>'
    + '<div class="preview-num"><span class="pn-label">CRIT</span><span class="pn-value">' + p.crit + '%</span></div>'
    + counter + '</div>'
    + verdict
    + (p.mods.length ? '<p class="preview-mods">' + p.mods.join('<br>') + '</p>' : '');
}

function renderActions(state, handlers) {
  const bar = $('action-bar');
  // With four or more actions the panel foot yields its space: the intent
  // line and the preview numbers outrank the static hint.
  $('panel').classList.toggle('many-actions', (state.actions || []).length >= 4);
  bar.innerHTML = '';
  for (const action of state.actions || []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    if (action.primary) btn.className = 'primary';
    if (action.wide) btn.className = (btn.className + ' wide').trim();
    btn.disabled = !!action.disabled;
    btn.innerHTML = action.label + (action.note ? '<span class="btn-note">' + action.note + '</span>' : '');
    btn.addEventListener('click', () => handlers.onAction(action.id));
    bar.appendChild(btn);
  }
}

function renderIntent(state) {
  const lines = intentLines(state);
  $('intent-line').textContent = lines.length
    ? 'Intent: ' + lines[0].replace('Captain of the Hollow', 'Captain')
    : 'Intent: no Hollow remain.';
}

export function showBanner(text, ms = 1400) {
  const banner = $('banner');
  banner.textContent = text;
  banner.hidden = false;
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => { banner.hidden = true; }, ms);
}

export function hideBanner() { $('banner').hidden = true; }

// Night camp backdrop for the draft and endings: stars, mountain bands,
// the beacon tower lit on the right, pines, a campfire and the five
// keepers resting as silhouettes along the bottom. Drawn, deterministic,
// no image files.
function campScene() {
  let stars = '';
  for (let i = 0; i < 110; i++) {
    const sx = (i * 173 + 41) % 1280, sy = (i * 97 + 13) % 330;
    const r = 0.9 + ((i * 37) % 10) / 6;
    stars += '<circle cx="' + sx + '" cy="' + sy + '" r="' + r.toFixed(1)
      + '" fill="#e9e2cf" opacity="' + (0.35 + ((i * 53) % 60) / 100).toFixed(2) + '"/>';
  }
  const pine = (x, y, s, fill) =>
    '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="' + fill + '">'
    + '<rect x="-3" y="-14" width="6" height="16"/>'
    + '<path d="M0-96 L26-44 L13-44 L32-6 L-32-6 L-13-44 L-26-44 Z"/></g>';
  const keeper = (x, gear) =>
    '<g transform="translate(' + x + ' 704)">'
    + '<path d="M-26 0 L-16-52 Q0-62 16-52 L26 0 Z" fill="#141c28"/>'
    + '<path d="M16-52 L26 0 L20 0 L11-48 Z" fill="#2a1c0e"/>'
    + '<circle cx="0" cy="-60" r="13" fill="#141c28"/>'
    + '<path d="M4-72 A13 13 0 0 1 12-54" fill="none" stroke="#ff7a26" stroke-width="2.4"/>'
    + gear + '</g>';
  return '<svg class="camp-scene" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
    + '<defs><radialGradient id="beaconGlow" cx="50%" cy="50%" r="50%">'
    + '<stop offset="0%" stop-color="#ff9a1f" stop-opacity="0.55"/>'
    + '<stop offset="55%" stop-color="#ff7a26" stop-opacity="0.18"/>'
    + '<stop offset="100%" stop-color="#ff7a26" stop-opacity="0"/></radialGradient>'
    + '<radialGradient id="fireGlow" cx="50%" cy="50%" r="50%">'
    + '<stop offset="0%" stop-color="#ff9a1f" stop-opacity="0.5"/>'
    + '<stop offset="100%" stop-color="#ff7a26" stop-opacity="0"/></radialGradient></defs>'
    + '<rect width="1280" height="720" fill="#0e1620"/>'
    + stars
    + '<circle cx="150" cy="92" r="34" fill="#e9e2cf"/>'
    + '<circle cx="166" cy="82" r="30" fill="#0e1620"/>'
    // Far and near mountain bands with pale caps.
    + '<path d="M0 340 L150 185 L270 300 L420 155 L560 310 L720 180 L880 320 L1030 200 L1280 350 L1280 720 L0 720 Z" fill="#22374d"/>'
    + '<path d="M420 155 L452 189 L432 181 L414 195 L398 180 Z" fill="#c9d4e2" opacity="0.85"/>'
    + '<path d="M720 180 L748 211 L730 204 L714 216 L700 203 Z" fill="#c9d4e2" opacity="0.75"/>'
    + '<path d="M150 185 L176 215 L158 208 L144 219 L132 206 Z" fill="#c9d4e2" opacity="0.7"/>'
    + '<path d="M1030 200 L1054 228 L1038 222 L1024 232 L1014 220 Z" fill="#c9d4e2" opacity="0.7"/>'
    + '<path d="M0 470 L190 350 L360 455 L560 345 L760 465 L960 360 L1280 480 L1280 720 L0 720 Z" fill="#182a3a"/>'
    // Beacon tower on the right shoulder, flame lit, banner hanging.
    + '<circle cx="1148" cy="238" r="150" fill="url(#beaconGlow)"/>'
    + '<g><path d="M1118 430 L1132 268 L1164 268 L1178 430 Z" fill="#2c3542"/>'
    + '<path d="M1148 268 L1164 268 L1178 430 L1152 430 Z" fill="#3d4857"/>'
    + '<rect x="1124" y="254" width="48" height="14" fill="#1c242f"/>'
    + '<path d="M1166 272 h22 v44 l-11-9-11 9 Z" fill="#c7500d"/>'
    + '<circle cx="1177" cy="290" r="5" fill="#ffd28a"/>'
    + '<path d="M1148 190 C1162 214 1168 228 1162 246 C1158 256 1138 256 1134 246 C1128 228 1134 214 1148 190 Z" fill="#ff7a26"/>'
    + '<path d="M1148 216 C1156 230 1158 238 1154 246 C1150 251 1146 251 1142 246 C1138 238 1140 230 1148 216 Z" fill="#ffd28a"/>'
    + '<path d="M1140 430 v-34 q8-12 16 0 v34 Z" fill="#0c0f14"/>'
    + '<rect x="1146" y="404" width="4" height="12" fill="#ff9a1f"/></g>'
    // Pine silhouettes framing the camp.
    + pine(56, 560, 1.7, '#0d1a16') + pine(122, 590, 1.25, '#10231b')
    + pine(1216, 575, 1.5, '#0d1a16') + pine(1158, 605, 1.05, '#10231b')
    + pine(196, 625, 0.85, '#0d1a16') + pine(1078, 632, 0.8, '#0d1a16')
    // Camp ground and fog wisps.
    + '<path d="M0 640 Q360 596 700 628 Q1040 658 1280 622 L1280 720 L0 720 Z" fill="#101a14"/>'
    + '<ellipse cx="180" cy="618" rx="230" ry="26" fill="#c4d6e6" opacity="0.08"/>'
    + '<ellipse cx="1100" cy="606" rx="250" ry="28" fill="#c4d6e6" opacity="0.09"/>'
    + '<ellipse cx="640" cy="660" rx="330" ry="24" fill="#c4d6e6" opacity="0.06"/>'
    // Campfire at the centre of the resting watch.
    + '<circle cx="640" cy="668" r="120" fill="url(#fireGlow)"/>'
    + '<g stroke="#3a2812" stroke-width="9" stroke-linecap="round">'
    + '<path d="M606 700 L668 678"/><path d="M674 700 L614 678"/></g>'
    + '<path d="M640 612 C656 638 662 654 654 674 C648 686 632 686 626 674 C618 654 624 638 640 612 Z" fill="#ff7a26"/>'
    + '<path d="M640 640 C649 654 651 664 646 674 C642 680 638 680 634 674 C629 664 631 654 640 640 Z" fill="#ffd28a"/>'
    + '<g fill="#4c4c55"><circle cx="598" cy="702" r="9"/><circle cx="624" cy="708" r="8"/>'
    + '<circle cx="656" cy="708" r="8"/><circle cx="682" cy="702" r="9"/></g>'
    // The five keepers resting: spear, bow, flame staff, horse, cross.
    + keeper(452, '<path d="M24 0 L24-104" stroke="#5a5148" stroke-width="5"/><path d="M24-122 L15-100 L33-100 Z" fill="#8a94a4"/>')
    + keeper(548, '<path d="M26-96 C44-70 44-34 26-8" fill="none" stroke="#5a5148" stroke-width="5"/>')
    + keeper(728, '<path d="M24 0 L28-78" stroke="#5a5148" stroke-width="5"/>'
      + '<path d="M29-112 C38-96 40-86 35-78 C31-72 25-74 23-80 C20-90 23-100 29-112 Z" fill="#ff7a26"/>')
    + '<g transform="translate(838 704)"><ellipse cx="0" cy="-34" rx="46" ry="21" fill="#141c28"/>'
    + '<path d="M30-46 L52-78 L68-68 L64-54 L44-34 Z" fill="#141c28"/>'
    + '<path d="M-42-44 L-56-6 L-40-10 Z" fill="#141c28"/>'
    + '<rect x="-34" y="-22" width="9" height="24" fill="#141c28"/><rect x="24" y="-22" width="9" height="24" fill="#141c28"/>'
    + '<path d="M34-70 A30 30 0 0 1 58-58" fill="none" stroke="#ff7a26" stroke-width="2.4"/></g>'
    + keeper(356, '<path d="M24 0 L24-70" stroke="#5a5148" stroke-width="5"/>'
      + '<path d="M19-98 h10 v12 h12 v10 H29 v12 H19 v-12 H7 v-10 h12 Z" fill="#2e6b4a"/>')
    + '</svg>';
}

// Between-map draft: night camp scene, three big upgrade cards with drawn
// art, squad roster with mini HP bars beneath. The overlay covers the
// whole window, so no battle HUD shows through.
export function showDraft(state, choices, onPick) {
  const overlay = $('overlay-screen');
  const roster = state.units.filter((u) => u.side === 'watch')
    .map((u) => {
      const frac = Math.max(0, Math.min(1, u.hp / u.maxHp));
      return '<span class="roster-chip"><span class="roster-initial">' + u.initial + '</span>'
        + '<span class="roster-name">' + u.name + ' ' + Math.max(0, u.hp) + '/' + u.maxHp + ' HP</span>'
        + '<span class="roster-hp"><i class="' + (frac <= 0.35 ? 'low' : '')
        + '" style="width:' + frac * 100 + '%"></i></span></span>';
    }).join('');
  overlay.innerHTML = campScene()
    + '<p class="title-kicker">Map ' + (state.mapIndex + 1) + ' of 3 cleared. Next: Map ' + (state.mapIndex + 2) + ' of 3, the watch rests by the beacon.</p>'
    + '<h2>Draft one upgrade</h2>'
    + '<div class="draft-cards">' + choices.map((c, i) =>
      '<button type="button" class="draft-card" data-pick="' + i + '">'
      + '<span class="draft-band" style="background:' + (UPGRADE_BAND[c.id] || '#c7500d') + '">'
      + '<svg class="draft-art" viewBox="0 0 100 100" aria-hidden="true">' + (UPGRADE_ART[c.id] || '') + '</svg>'
      + '<span class="draft-glyph">' + c.glyph + '</span></span>'
      + '<h3>' + c.name + '</h3><p>' + c.text + '</p></button>').join('')
    + '</div>'
    + '<div class="roster-row">' + roster + '</div>'
    + '<p class="title-keys">Fallen keepers rise at half health. Everyone heals a third.</p>';
  overlay.hidden = false;
  overlay.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => { overlay.hidden = true; onPick(choices[Number(btn.dataset.pick)]); });
  });
}

export function showEnding(state, won, grade, onRestart) {
  const overlay = $('overlay-screen');
  overlay.innerHTML = campScene() + (won
    ? '<p class="title-kicker">All three beacons still burn.</p><h2>The watch holds</h2>'
      + '<div class="grade-big">' + grade + '</div>'
      + '<div class="end-stats"><span><b>' + state.stats.turns + '</b>rounds</span>'
      + '<span><b>' + state.stats.lost + '</b>keepers lost</span>'
      + '<span><b>' + state.stats.kills + '</b>Hollow felled</span></div>'
    : '<p class="title-kicker">The last beacon gutters out.</p><h2>The fog takes the mountain</h2>'
      + '<div class="end-stats"><span><b>' + (state.mapIndex + 1) + ' / 3</b>maps reached</span>'
      + '<span><b>' + state.stats.kills + '</b>Hollow felled</span></div>');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'big-action';
  btn.textContent = 'Light the beacons again';
  btn.addEventListener('click', () => { overlay.hidden = true; onRestart(); });
  overlay.appendChild(btn);
  overlay.hidden = false;
}
