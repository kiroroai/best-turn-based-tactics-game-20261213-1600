// EMBERWATCH HUD: objective banner, turn-order strip, unit card, damage preview
// panel with big numbers, action buttons, one intent line, draft and endings.
// The panel stays narrow on purpose; the board carries the detail (intent
// badges, HP bars), so no battle log or intent list competes with it.

import { STATUS_INFO } from './units.js';
import { intentLines } from './ai.js';

const $ = (id) => document.getElementById(id);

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

function renderUnitCard(state) {
  const u = state.units.find((v) => v.id === state.inspectId) || state.units.find((v) => v.id === state.currentId);
  const card = $('unit-card');
  if (!u) { card.innerHTML = ''; return; }
  const frac = Math.max(0, u.hp / u.maxHp);
  card.innerHTML =
    '<div class="unit-head"><div class="unit-badge ' + u.side + '">' + u.initial + '</div>'
    + '<div><h2>' + u.name + '</h2><p class="unit-sub">' + u.weapon
    + ' · range ' + u.rangeMin + (u.rangeMax > u.rangeMin ? ' to ' + u.rangeMax : '') + '</p></div></div>'
    + '<div class="hp-row"><div class="hp-bar"><i class="' + (frac <= 0.35 ? 'low' : '')
    + '" style="width:' + frac * 100 + '%"></i></div>'
    + '<span class="hp-num">' + u.hp + ' / ' + u.maxHp + ' HP</span></div>'
    + '<div class="stat-row">'
    + '<span class="stat">Move <b>' + u.move + '</b></span>'
    + '<span class="stat">Attack <b>' + u.atk + '</b></span>'
    + '<span class="stat">Defence <b>' + u.def + '</b></span>'
    + '<span class="stat">Speed <b>' + u.speed + '</b></span>'
    + statusTags(u)
    + '</div>'
    + '<p style="margin:6px 0 0;font-size:13.5px;font-weight:600">' + u.trait + '</p>';
}

function renderPreview(state) {
  const card = $('preview-card');
  const p = state.preview;
  if (!p) {
    card.innerHTML = '<h3>Damage preview</h3><p class="preview-empty">'
      + (state.phaseHint || 'Select a keeper, move on blue tiles, then strike on red.')
      + '</p>';
    return;
  }
  const counter = p.counter
    ? '<div class="preview-num counter"><span class="pn-label">COUNTER</span><span class="pn-value">'
      + p.counter.dmg + '</span><span class="pn-label">' + p.counter.hit + '% to hit back</span></div>'
    : '<div class="preview-num counter"><span class="pn-label">COUNTER</span><span class="pn-value">0</span>'
      + '<span class="pn-label">no counter</span></div>';
  card.innerHTML = '<h3>' + p.title + '</h3>'
    + '<div class="preview-nums">'
    + '<div class="preview-num"><span class="pn-label">DAMAGE</span><span class="pn-value">' + p.dmg + '</span></div>'
    + '<div class="preview-num"><span class="pn-label">HIT</span><span class="pn-value">' + p.hit + '%</span></div>'
    + '<div class="preview-num"><span class="pn-label">CRIT</span><span class="pn-value">' + p.crit + '%</span></div>'
    + counter + '</div>'
    + (p.mods.length ? '<p class="preview-mods">' + p.mods.join('<br>') + '</p>' : '');
}

function renderActions(state, handlers) {
  const bar = $('action-bar');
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

// Between-map draft: full frame, three big upgrade cards, squad roster
// beneath. The overlay covers the whole window, so no battle HUD (unit
// card, preview panel, turn order, old objective) shows through.
export function showDraft(state, choices, onPick) {
  const overlay = $('overlay-screen');
  const roster = state.units.filter((u) => u.side === 'watch')
    .map((u) => '<span class="roster-chip">' + u.name + ' ' + Math.max(0, u.hp) + '/' + u.maxHp + ' HP</span>').join('');
  overlay.innerHTML = '<p class="title-kicker">Map ' + (state.mapIndex + 1) + ' of 3 cleared. Next: Map ' + (state.mapIndex + 2) + ' of 3, the watch rests by the beacon.</p>'
    + '<h2>Draft one upgrade</h2>'
    + '<div class="draft-cards">' + choices.map((c, i) =>
      '<button type="button" class="draft-card" data-pick="' + i + '">'
      + '<span class="draft-glyph">' + c.glyph + '</span><h3>' + c.name + '</h3><p>' + c.text + '</p></button>').join('')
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
  overlay.innerHTML = won
    ? '<p class="title-kicker">All three beacons still burn.</p><h2>The watch holds</h2>'
      + '<div class="grade-big">' + grade + '</div>'
      + '<div class="end-stats"><span><b>' + state.stats.turns + '</b>rounds</span>'
      + '<span><b>' + state.stats.lost + '</b>keepers lost</span>'
      + '<span><b>' + state.stats.kills + '</b>Hollow felled</span></div>'
    : '<p class="title-kicker">The last beacon gutters out.</p><h2>The fog takes the mountain</h2>'
      + '<div class="end-stats"><span><b>' + (state.mapIndex + 1) + ' / 3</b>maps reached</span>'
      + '<span><b>' + state.stats.kills + '</b>Hollow felled</span></div>';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'big-action';
  btn.textContent = 'Light the beacons again';
  btn.addEventListener('click', () => { overlay.hidden = true; onRestart(); });
  overlay.appendChild(btn);
  overlay.hidden = false;
}
