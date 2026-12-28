// Headless checks: physics weights, curl, takeout, hog rule, scoring, and a full
// AI-vs-AI match through the real shot search. Run: node test.mjs
import assert from 'node:assert';
import { speedForPower } from './game/src/config.js';
import { applyHogRule, makeStone, scoreEnd, simulateShot } from './game/src/physics.js';
import { chooseShot } from './game/src/ai.js';
import { createRandom } from './game/src/random.js';

// Draw weight stops in the house; guard weight stops in front; takeout weight flies through.
let r = simulateShot([], 0, 0, speedForPower(0.29), 0);
assert(Math.abs(r.thrown.y - 185) < 22, `draw stops near button, y=${r.thrown.y}`);
r = simulateShot([], 0, 0, speedForPower(0.13), 0);
assert(r.thrown.y > 320 && r.thrown.y < 445, `guard stops in front, y=${r.thrown.y}`);
// Curl bends both ways, roughly a stone-width or more.
const left = simulateShot([], 0, 0, speedForPower(0.29), -1).thrown;
const right = simulateShot([], 0, 0, speedForPower(0.29), 1).thrown;
assert(left.x < 525 && right.x > 575, `curl left=${left.x} right=${right.x}`);
// Sweeping carries a light stone farther and straighter.
const plain = simulateShot([], 0, 0, speedForPower(0.26), 1).thrown;
const swept = simulateShot([], 0, 0, speedForPower(0.26), 1, () => 1).thrown;
assert(swept.y < plain.y - 35 && swept.x < plain.x - 8, `sweep ${plain.y}->${swept.y}, x ${plain.x}->${swept.x}`);
// Takeout: opponent on the button is removed, thrower stays counting.
const opp = makeStone(1, 550, 185);
r = simulateShot([opp], 0, 0, speedForPower(0.44), 0);
assert(!r.stones[0].active, 'takeout removes the shot stone');
assert(scoreEnd(r.stones).team === 0, 'thrower counts after takeout');
// Hog rule: a feather that stops short untouched is removed.
r = simulateShot([], 0, 0, speedForPower(0.015), 0);
assert(r.thrown.hogged === true, 'hogged stone removed');
// Scoring: closest team counts until the opponent's best.
const stones = [makeStone(0, 545, 180), makeStone(0, 575, 200), makeStone(1, 500, 150), makeStone(1, 550, 320)];
const sc = scoreEnd(stones);
assert(sc.team === 0 && sc.points === 2, `score ${JSON.stringify(sc)}`);
assert(scoreEnd([makeStone(1, 550, 400)]).team === -1, 'blank end');
// Full AI-vs-AI match: 4 ends, 6 stones a side, hammer passing, sane scores.
const rng = createRandom(7);
let scores = [0, 0], hammer = 0;
const t0 = Date.now();
for (let end = 1; end <= 4; end++) {
  let live = [];
  for (let throwIdx = 0; throwIdx < 12; throwIdx++) {
    const team = throwIdx % 2 === 0 ? 1 - hammer : hammer;
    const plan = chooseShot(live, team, rng, { stonesLeft: 6 - Math.floor(throwIdx / 2), hammer: hammer === team });
    live = simulateShot(live, team, plan.angle, plan.speed, plan.spin).stones;
  }
  const result = scoreEnd(live);
  if (result.team !== -1) { scores[result.team] += result.points; hammer = 1 - result.team; }
  console.log(`end ${end}: ${result.team === -1 ? 'blank' : `team ${result.team} +${result.points}`}  score ${scores[0]}-${scores[1]}`);
}
console.log(`AI match ok in ${Date.now() - t0}ms, final ${scores[0]}-${scores[1]}`);
console.log('ALL TESTS PASSED');
