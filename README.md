# EMBERWATCH

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kiroroai/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kiroroai/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty [best-turn-based-tactics-game-20261213-1600](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Five signal-keepers hold mountain beacon towers against the Hollow, pale husks
that climb out of the fog. Five keeper classes, five Hollow kinds including
the Captain, three maps, nine draft upgrades. A turn-based tactics campaign
that ends: initiative turn order, blue move tiles and red attack range with a
dashed shot trajectory and forecast tag, terrain (forest cover, high ground,
water and causeways, ruin walls, healing beacons) named in the unit panel,
flanking, charge, guard aura, burn / poison / root status, cooldown abilities,
counterattacks, enemy intent badges, a LETHAL marker when a previewed strike
kills, undo-move before acting, an upgrade draft at the night camp between
maps, and a graded victory screen.

Play: serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080). Mouse, or arrows / WASD + Enter, Esc steps back,
U undoes a move, Tab cycles units, Space waits. No network, no build step,
synthesized sound. Add `?seed=123` for a reproducible battle.

Source layout: `game/src/units.js` (classes, enemies, upgrades), `maps.js`
(three maps, terrain), `rules.js` (pathfinding, line of sight, damage,
status, turn order), `ai.js` (enemy decisions and intent), `board.js`
(canvas rendering), `view.js` (HUD, preview panel, draft, endings),
`audio.js` (WebAudio synth), `shots.js` (staged screenshot scenes),
`main.js` (boot, input, turn engine).

MIT licensed, see LICENSE.
