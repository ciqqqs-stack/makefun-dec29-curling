// Stone physics and end scoring. Pure logic, no browser: the same code drives the
// live game, the aim-preview trajectory, the AI's shot search and the node tests.
import { PHYSICS, SHEET, STONE_R } from './config.js';

let nextId = 1;
export function makeStone(team, x, y) {
  return { id: nextId++, team, x, y, vx: 0, vy: 0, spin: 0, angle: 0, active: true, thrown: false, touched: false };
}
export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}
export function speedOf(s) { return Math.hypot(s.vx, s.vy); }
export function distToButton(s) { return Math.hypot(s.x - SHEET.cx, s.y - SHEET.houseY); }
export function inHouse(s) { return s.active && distToButton(s) <= SHEET.rings[0] + STONE_R; }

/**
 * Advance all stones one fixed step.
 * opts: { sweepId, sweep (0..1 intensity) } — sweeping the named stone cuts its
 * friction and curl. Returns collision events [{x,y,impact}] for sound/particles.
 */
export function stepStones(stones, dt, opts = {}) {
  const events = [];
  for (const s of stones) {
    if (!s.active) continue;
    const sp = speedOf(s);
    if (sp <= 0) continue;
    const sweeping = opts.sweepId === s.id && opts.sweep > 0;
    const friction = PHYSICS.friction * (sweeping ? 1 - opts.sweep * (1 - PHYSICS.sweepFriction) : 1);
    // Curl: lateral acceleration perpendicular to travel, stronger as the stone slows —
    // that late bend is the whole soul of the sport.
    if (s.spin !== 0) {
      const curlFactor = sweeping ? 1 - opts.sweep * (1 - PHYSICS.sweepCurl) : 1;
      const lat = s.spin * PHYSICS.curl * (0.3 + 0.7 * Math.max(0, 1 - sp / 380)) * curlFactor;
      const px = -s.vy / sp, py = s.vx / sp; // left-hand perpendicular
      // spin +1 curls to the thrower's right as it travels up-sheet (vy<0 => px>0)
      s.vx += px * lat * dt;
      s.vy += py * lat * dt;
    }
    const ns = speedOf(s);
    const dec = friction * dt;
    if (ns <= Math.max(dec, PHYSICS.stopSpeed * dt * 60 * 0.02) || ns - dec <= 0) {
      if (ns < PHYSICS.stopSpeed + dec) { s.vx = 0; s.vy = 0; }
    } else {
      const k = (ns - dec) / ns;
      s.vx *= k; s.vy *= k;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 0.9 + speedOf(s) * dt * 0.004;
    // Out of play: across a sideline or fully past the back line.
    if (s.x < SHEET.left + 5 || s.x > SHEET.right - 5 || s.y < SHEET.backY - 8 || s.y > SHEET.bottom + 30) {
      s.active = false; s.vx = 0; s.vy = 0; s.out = true;
    }
  }
  // Stone-on-stone: equal masses, exchange the normal component with restitution.
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.active) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rvn < 0) {
        const impulse = -(1 + PHYSICS.restitution) / 2 * rvn;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.touched = b.touched = true;
        if (Math.abs(rvn) > 12) events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, impact: Math.abs(rvn) });
        // A struck stone picks up a whisper of the thrower's rotation.
        if (speedOf(b) > speedOf(a)) b.spin = a.spin * 0.25;
      }
    }
  }
  return events;
}

export function allStopped(stones) {
  return stones.every((s) => !s.active || speedOf(s) === 0);
}

/** Deliver a stone from the hack. angle is radians from straight up-sheet (+ = right). */
export function deliver(stones, team, angle, speed, spin) {
  const s = makeStone(team, SHEET.cx, SHEET.hackY);
  s.vx = Math.sin(angle) * speed;
  s.vy = -Math.cos(angle) * speed;
  s.spin = spin;
  s.thrown = true;
  stones.push(s);
  return s;
}

/** Simulate a delivery on a clone until everything rests; returns the clone. */
export function simulateShot(stones, team, angle, speed, spin, sweepPlan = null) {
  const sim = cloneStones(stones);
  const thrown = deliver(sim, team, angle, speed, spin);
  for (let i = 0; i < 60 * 14 && !allStopped(sim); i++) {
    const sweep = sweepPlan ? sweepPlan(thrown, sim, i) : 0;
    stepStones(sim, 1 / 60, { sweepId: thrown.id, sweep });
  }
  applyHogRule(sim, thrown);
  return { stones: sim, thrown };
}

/** A delivered stone that stops short of the hog line without touching anything is removed. */
export function applyHogRule(stones, thrown) {
  if (thrown && thrown.active && !thrown.touched && thrown.y + STONE_R > SHEET.hogY) {
    thrown.active = false; thrown.hogged = true;
    return true;
  }
  return false;
}

/**
 * Score an end: the team with the stone closest to the button scores one for each
 * of its stones closer than the opponent's best. Returns {team, points, counting:[ids]}
 * with team -1 for a blank end.
 */
export function scoreEnd(stones) {
  const inPlay = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (inPlay.length === 0) return { team: -1, points: 0, counting: [] };
  const winner = inPlay[0].team;
  const counting = [];
  for (const s of inPlay) {
    if (s.team !== winner) break;
    counting.push(s.id);
  }
  return { team: winner, points: counting.length, counting };
}

/** Who is shot rock right now, and how many they would score if the end stopped. */
export function currentShot(stones) {
  const r = scoreEnd(stones);
  return r.team === -1 ? null : r;
}
