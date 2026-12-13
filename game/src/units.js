// EMBERWATCH unit definitions: five watch classes, five Hollow kinds, upgrade pool.
// Stats are plain data; rules.js turns them into moves, shots and damage.

export const WATCH_CLASSES = {
  warden: {
    kind: 'warden', name: 'Warden', initial: 'W', side: 'watch',
    hp: 30, move: 4, speed: 5, atk: 8, def: 3, rangeMin: 1, rangeMax: 1, hit: 90,
    weapon: 'Beacon spear',
    trait: 'Guard aura: adjacent allies take 2 less damage',
    ability: { name: 'Shield Wall', cooldown: 3, note: 'Self and neighbours +3 defence for 2 rounds' },
  },
  longbow: {
    kind: 'longbow', name: 'Longbow', initial: 'L', side: 'watch',
    hp: 20, move: 4, speed: 8, atk: 9, def: 1, rangeMin: 2, rangeMax: 3, hit: 85,
    weapon: 'Signal longbow',
    trait: 'Range 2 to 3. Cannot counter adjacent foes',
    ability: { name: 'Piercing Shot', cooldown: 3, note: 'Range 2 to 4, +3 damage, ignores forest cover' },
  },
  pyrekeeper: {
    kind: 'pyrekeeper', name: 'Pyrekeeper', initial: 'P', side: 'watch',
    hp: 21, move: 4, speed: 6, atk: 10, def: 1, rangeMin: 1, rangeMax: 2, hit: 85,
    weapon: 'Fire bolt',
    trait: 'Hits set the target burning for 2 rounds',
    ability: { name: 'Ember Burst', cooldown: 3, note: 'Blast a 3 by 3 patch at range 3, sets burn' },
  },
  rider: {
    kind: 'rider', name: 'Rider', initial: 'R', side: 'watch',
    hp: 26, move: 6, speed: 9, atk: 9, def: 2, rangeMin: 1, rangeMax: 1, hit: 88,
    weapon: 'Courier lance',
    trait: 'Charge: +3 damage after moving 4 or more tiles',
    ability: { name: 'Lance Rush', cooldown: 3, note: 'Adjacent strike at +4 damage, knocks back' },
  },
  mender: {
    kind: 'mender', name: 'Mender', initial: 'M', side: 'watch',
    hp: 20, move: 4, speed: 7, atk: 5, def: 1, rangeMin: 1, rangeMax: 1, hit: 85,
    weapon: 'Ashwood staff',
    trait: 'Mends wounds and cleanses burn, poison and root',
    ability: { name: 'Mend', cooldown: 2, note: 'Heal an ally 12 at range 2 and cleanse status' },
  },
};

export const HOLLOW_KINDS = {
  husk: {
    kind: 'husk', name: 'Husk', initial: 'H', side: 'hollow',
    hp: 18, move: 4, speed: 4, atk: 7, def: 1, rangeMin: 1, rangeMax: 1, hit: 82,
    weapon: 'Bone claws', trait: 'Slow melee husk of the fog',
  },
  spitter: {
    kind: 'spitter', name: 'Spitter', initial: 'S', side: 'hollow',
    hp: 15, move: 3, speed: 6, atk: 6, def: 0, rangeMin: 2, rangeMax: 2, hit: 80,
    weapon: 'Fog spit', trait: 'Range 2. Hits poison for 2 rounds. Keeps its distance',
  },
  brute: {
    kind: 'brute', name: 'Brute', initial: 'B', side: 'hollow',
    hp: 34, move: 3, speed: 3, atk: 11, def: 3, rangeMin: 1, rangeMax: 1, hit: 80,
    weapon: 'Gate maul', trait: 'Heavy and slow. Hits knock the target back',
  },
  shade: {
    kind: 'shade', name: 'Shade', initial: 'D', side: 'hollow',
    hp: 16, move: 6, speed: 10, atk: 8, def: 0, rangeMin: 1, rangeMax: 1, hit: 88,
    weapon: 'Fog knife', trait: 'Fast flanker. Hits can root the target in place',
  },
  captain: {
    kind: 'captain', name: 'Captain of the Hollow', initial: 'C', side: 'hollow',
    hp: 58, move: 4, speed: 6, atk: 13, def: 4, rangeMin: 1, rangeMax: 1, hit: 85,
    weapon: 'Bellbreaker sword', trait: 'Boss. Cleaves every adjacent foe. Calls reinforcements at half health',
  },
};

let nextUnitId = 1;

// Build one live unit from its definition, with campaign upgrades folded in.
export function makeUnit(kind, x, y, upgrades = {}) {
  const def = WATCH_CLASSES[kind] || HOLLOW_KINDS[kind];
  const u = {
    id: nextUnitId++, kind, name: def.name, initial: def.initial, side: def.side,
    x, y, drawX: x, drawY: y,
    maxHp: def.hp, hp: def.hp, move: def.move, speed: def.speed,
    atk: def.atk, def: def.def, rangeMin: def.rangeMin, rangeMax: def.rangeMax,
    hit: def.hit, weapon: def.weapon, trait: def.trait,
    ability: def.ability || null, cooldown: 0,
    status: {}, guardRounds: 0, movedTiles: 0, alive: true, acted: false,
    intentTargetId: null, flash: 0,
  };
  if (u.side === 'watch') applyUpgrades(u, upgrades);
  return u;
}

export function applyUpgrades(u, up) {
  if (up.vigor) { u.maxHp += 4 * up.vigor; u.hp += 4 * up.vigor; }
  if (up.edge) u.atk += up.edge;
  if (up.boots) u.move += up.boots;
  if (up.aim) u.hit += 8 * up.aim;
  if (up.farshot && u.kind === 'longbow') u.rangeMax += up.farshot;
  if (up.aegis && u.kind === 'warden') u.def += up.aegis;
}

export const UPGRADES = [
  { id: 'vigor', glyph: 'V', name: 'Beacon Vigor', text: 'Every keeper gains +4 max HP, healed at once.' },
  { id: 'edge', glyph: 'E', name: 'Ember Edge', text: 'Every keeper deals +1 damage with every strike.' },
  { id: 'boots', glyph: 'B', name: 'Causeway Boots', text: 'Every keeper moves +1 tile each turn.' },
  { id: 'aim', glyph: 'A', name: 'Signal Aim', text: 'Every keeper gains +8 percent hit chance.' },
  { id: 'farshot', glyph: 'F', name: 'Farshot String', text: 'The Longbow gains +1 attack range.' },
  { id: 'aegis', glyph: 'G', name: 'Tower Aegis', text: 'The Warden gains +2 defence and a stronger aura.' },
  { id: 'tonics', glyph: 'T', name: 'Mender Satchel', text: 'Gain 2 extra tonics and heal the whole watch 8.' },
  { id: 'pyre', glyph: 'P', name: 'Deep Pyre', text: 'Burning foes take +2 damage each round.' },
  { id: 'mend', glyph: 'M', name: 'Bright Mend', text: 'The Mender heals +6 more with Mend.' },
];

export const STATUS_INFO = {
  burn: { label: 'Burning', letter: 'B', color: '#ff7a26' },
  poison: { label: 'Poisoned', letter: 'P', color: '#7ac74f' },
  root: { label: 'Rooted', letter: 'R', color: '#c9a86a' },
};
