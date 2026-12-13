// EMBERWATCH campaign maps: three 10 by 8 boards with distinct terrain and objectives.
// Terrain chars: . plain, F forest, H hill, ~ water, = bridge, # ruin wall, B beacon tower.

export const BOARD_W = 10;
export const BOARD_H = 8;

export const TERRAIN = {
  '.': { name: 'Mountain path', moveCost: 1 },
  F: { name: 'Pine forest', moveCost: 2, cover: true },
  H: { name: 'High ground', moveCost: 2, high: true },
  '~': { name: 'Cold water', moveCost: Infinity },
  '=': { name: 'Causeway bridge', moveCost: 1 },
  '#': { name: 'Ruin wall', moveCost: Infinity, blocksSight: true },
  B: { name: 'Beacon tower', moveCost: Infinity, blocksSight: true, beacon: true },
};

export const MAPS = [
  {
    name: 'First Bell',
    objective: 'Defeat the Hollow pack',
    objectiveNote: 'Hold the beacon slope. Forest gives cover, the hill gives aim.',
    fogTurns: 0,
    rows: [
      '..F....F..',
      '.H..##..F.',
      '...F....H.',
      '.B...F....',
      '....HH..F.',
      '..F....##.',
      '.H..F.....',
      '....F..H..',
    ],
    watch: [
      ['warden', 2, 3], ['longbow', 1, 4], ['pyrekeeper', 2, 5],
      ['rider', 1, 6], ['mender', 1, 2],
    ],
    hollow: [
      ['husk', 7, 2], ['husk', 8, 4], ['husk', 7, 5],
      ['spitter', 9, 3], ['shade', 8, 1], ['brute', 8, 6],
    ],
  },
  {
    name: 'The Sunken Causeway',
    objective: 'Cross the causeway, defeat the pack',
    objectiveNote: 'Fog closes in: win within 12 rounds or the watch is lost.',
    fogTurns: 12,
    rows: [
      '..F.~..F..',
      '.H..~.##..',
      '....=...H.',
      '.B..~..F..',
      '..F.~.....',
      '....=..F..',
      '.H..~.##..',
      '....~..H..',
    ],
    watch: [
      ['warden', 2, 3], ['longbow', 1, 4], ['pyrekeeper', 2, 5],
      ['rider', 1, 6], ['mender', 1, 2],
    ],
    hollow: [
      ['husk', 6, 2], ['husk', 7, 5], ['husk', 8, 3],
      ['spitter', 9, 2], ['spitter', 9, 6], ['shade', 7, 0], ['brute', 8, 5],
    ],
  },
  {
    name: 'Captain of the Hollow',
    objective: 'Defeat the Captain of the Hollow',
    objectiveNote: 'The Captain cleaves and calls reinforcements at half health.',
    fogTurns: 0,
    rows: [
      '..F....F..',
      '.H..##....',
      '...F...HH.',
      '.B.....HB.',
      '....HH....',
      '..F...##..',
      '.H..F.....',
      '....F..H..',
    ],
    watch: [
      ['warden', 2, 3], ['longbow', 1, 4], ['pyrekeeper', 2, 5],
      ['rider', 1, 6], ['mender', 1, 2],
    ],
    hollow: [
      ['captain', 7, 3], ['husk', 7, 2], ['husk', 7, 4],
      ['spitter', 9, 1], ['shade', 8, 6], ['brute', 8, 2],
    ],
    reinforcements: [['husk', 9, 0], ['husk', 9, 7], ['shade', 9, 4]],
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return '#';
  return map.rows[y][x];
}

export function terrainInfo(map, x, y) {
  return TERRAIN[terrainAt(map, x, y)];
}
