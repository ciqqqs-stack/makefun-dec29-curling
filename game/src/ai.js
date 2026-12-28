// Ember, the AI skip. It does not cheat: it searches the same shot space the player
// has (aim x weight x curl), simulates each candidate with the real physics, scores
// the resulting house, and plays the best — then adds human execution error, so a
// draw can finish a stone-width heavy and a takeout can tick and stay.
import { SHEET, STONE_R } from './config.js';
import { distToButton, inHouse, scoreEnd, simulateShot } from './physics.js';

/** How good the house looks for `team` if the end stopped now. Higher is better. */
export function evaluate(stones, team) {
  let value = 0;
  for (const s of stones) {
    if (!s.active) continue;
    const sign = s.team === team ? 1 : -1;
    const d = distToButton(s);
    if (d <= SHEET.rings[0] + STONE_R) {
      value += sign * ((SHEET.rings[0] + STONE_R - d) * 0.55 + (d < 42 ? 26 : 0) + (d < 20 ? 18 : 0));
    } else if (s.y > SHEET.houseY && s.y < SHEET.hogY + 30) {
      // A guard: in front of the house, near the centre line, is a plan waiting to happen.
      const centrality = Math.max(0, 1 - Math.abs(s.x - SHEET.cx) / 110);
      const depth = s.y > 300 && s.y < 445 ? 1 : 0.45;
      value += sign * 20 * centrality * depth;
    }
  }
  const score = scoreEnd(stones);
  if (score.team === team) value += 30 + score.points * 26;
  else if (score.team !== -1) value -= 30 + score.points * 26;
  return value;
}

function gauss(rng) {
  return (rng() + rng() + rng() - 1.5) / 1.5; // ~[-1,1], centre-heavy
}

/**
 * Choose a delivery {angle, speed, spin, kind} for `team`.
 * context: { stonesLeft (incl. this one), hammer, scoreDiff } shapes risk:
 * with hammer and last stone it hunts points; without, it protects a steal.
 */
export function chooseShot(stones, team, rng, context = {}) {
  const before = evaluate(stones, team);
  const oppShot = scoreEnd(stones);
  const speeds = [168, 186, 202, 216, 230, 246, 264, 286, 312];
  let best = null;
  for (const spin of [-1, 1]) {
    for (let deg = -7.5; deg <= 7.51; deg += 1.25) {
      const angle = (deg * Math.PI) / 180;
      for (const speed of speeds) {
        const { stones: after, thrown } = simulateShot(stones, team, angle, speed, spin);
        let value = evaluate(after, team);
        // Name the shot by what it did, for the on-screen call.
        const hitOpp = stones.some((s) => s.team !== team && s.active &&
          !after.find((t) => t.id === s.id)?.active);
        const kind = hitOpp ? 'takeout' : (thrown.active && inHouse(thrown) ? 'draw'
          : (thrown.active && thrown.y > SHEET.houseY + 60 ? 'guard' : 'draw'));
        // Taste: a skip prefers the shot that fits the moment.
        if (context.stonesLeft === 1 && context.hammer) value += kind === 'draw' ? 6 : 0;
        if (oppShot.team !== -1 && oppShot.team !== team && kind === 'takeout') value += 5;
        if (context.stonesLeft >= 4 && kind === 'guard' && oppShot.team === -1) value += 4;
        value += rng() * 2.5; // variety between near-equal plans
        if (!best || value > best.value) best = { angle, speed, spin, kind, value };
      }
    }
  }
  // Execution error: good club curler, not a robot.
  const err = context.skill ?? 1;
  best.angle += gauss(rng) * 0.0062 * err;
  best.speed *= 1 + gauss(rng) * 0.016 * err;
  best.gain = best.value - before;
  return best;
}

/** Should Ember's sweepers work on this sliding stone? Yes if it will finish light. */
export function aiWantsSweep(stones, thrown) {
  if (!thrown.active || thrown.touched) return false;
  // Project the resting place with no sweeping.
  const sim = stones.map((s) => ({ ...s }));
  const mine = sim.find((s) => s.id === thrown.id);
  return mine !== undefined && projectStopY(mine) > SHEET.houseY + 55 && thrown.y > SHEET.hogY - 40;
}
function projectStopY(s) {
  const sp = Math.hypot(s.vx, s.vy);
  if (sp === 0 || s.vy >= 0) return s.y;
  const travel = (sp * sp) / (2 * 52);
  return s.y - travel * (-s.vy / sp);
}
