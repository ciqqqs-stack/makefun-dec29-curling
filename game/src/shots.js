// Screenshot scenes (?shot=start|play|sweep|end): deterministic, seeded positions
// staged through the real state shape, so each frame is the game itself — house,
// both teams' stones, a brush trail, and end / hammer / score on screen.
import { SHEET } from './config.js';
import { makeStone } from './physics.js';
import { createRandom } from './random.js';

function stone(state, team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.angle = angle; s.thrown = true;
  state.stones.push(s);
  return s;
}

/** A swept path: from the hack, bending gently, up to (x, y). */
function brushTrail(state, x, y, bend = 26) {
  state.trail = [];
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    state.trail.push({
      x: SHEET.cx + (x - SHEET.cx) * t + Math.sin(t * Math.PI) * bend * (1 - t * 0.4),
      y: SHEET.hackY + (y - SHEET.hackY) * t,
    });
  }
}

function midEndHouse(state) {
  stone(state, 0, 532, 166, 0.7);   // Aurora shot rock, biting the button
  stone(state, 1, 592, 208, 2.1);   // Ember counting second
  stone(state, 1, 468, 142, 1.2);   // Ember on the 8-foot
  stone(state, 0, 616, 128, 2.8);   // Aurora wide in the 12-foot
  stone(state, 0, 516, 348, 0.2);   // Aurora centre guard
  stone(state, 1, 574, 392, 1.7);   // Ember guard, offset
}

function base(state) {
  state.screen = 'play'; state.paused = false; state.help = false;
  state.stones = []; state.particles = []; state.counting = [];
  state.end = 3; state.scores = [2, 1]; state.endScores = [[2, 0], [0, 1]];
  state.hammer = 0; state.turnTeam = 0; state.thrownCount = [3, 3];
  state.sweepIntensity = 0; state.sweepingStone = null; state.currentStone = null;
  state.lastEndResult = null; state.winner = -1; state.power = 0.29; state.spin = -1;
  state.aimAngle = 0.045; state.fineAim = 0; state.time = 12.4;
}

export function stageShot(state, name) {
  base(state);
  if (name === 'play') {
    state.phase = 'charge'; state.power = 0.31;
    midEndHouse(state);
    brushTrail(state, 516, 348, -20); // the guard was swept into place
    state.message = 'Draw behind your guard';
    state.subMessage = 'Release at DRAW weight — dotted line is the true path';
  } else if (name === 'sweep') {
    state.phase = 'slide'; state.thrownCount = [4, 3];
    midEndHouse(state);
    const sliding = stone(state, 0, 566, 322, 1.1);
    sliding.vx = -14; sliding.vy = -148; sliding.spin = -1;
    state.currentStone = sliding; state.sweepingStone = sliding;
    state.sweepIntensity = 1;
    brushTrail(state, 566, 322, 30);
    const rng = createRandom(99);
    for (let i = 0; i < 42; i++) {
      state.particles.push({
        x: 566 + (rng() - 0.5) * 76, y: 296 + (rng() - 0.5) * 34,
        vx: 0, vy: 0, r: 1 + rng() * 2.4, life: 0.35 + rng() * 0.6,
      });
    }
    state.message = 'SWEEP! Carry it to the button';
    state.subMessage = 'Brushing cuts friction and straightens the curl';
  } else if (name === 'end') {
    state.phase = 'endBanner';
    state.thrownCount = [6, 6];
    const a = stone(state, 0, 540, 172, 0.7);
    const b = stone(state, 0, 578, 196, 2.4);
    stone(state, 1, 486, 226, 1.1);
    stone(state, 1, 622, 158, 2.9);
    stone(state, 0, 516, 348, 0.2);
    stone(state, 1, 574, 392, 1.7);
    state.counting = [a.id, b.id];
    state.endScores = [[2, 0, 2], [0, 1, 0]];
    state.scores = [4, 1]; state.hammer = 1; state.turnTeam = 1;
    state.lastEndResult = { team: 0, points: 2, counting: state.counting };
    state.power = 0;
    brushTrail(state, 540, 190, 24);
    state.message = 'Aurora scores 2';
    state.subMessage = 'Hammer passes to Ember for end 4';
  } else { // start / title
    state.phase = 'aim';
    midEndHouse(state);
    brushTrail(state, 532, 180, 28);
    state.message = 'End 3 — Aurora holds the hammer';
    state.subMessage = 'Aurora 2 – 1 Ember';
    state.screen = 'title';
  }
  return state;
}
