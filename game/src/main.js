// Aurora Sheet — boot, match flow and the one loop.
// Four ends, six stones a side per end, hammer to the team that did not score.
// You are Aurora (teal); Ember (orange) is an AI skip that searches real shots.
import { MATCH, SHEET, STEP, TEAMS, powerForSpeed, speedForPower } from './config.js';
import { allStopped, applyHogRule, deliver, scoreEnd, speedOf, stepStones } from './physics.js';
import { aiWantsSweep, chooseShot } from './ai.js';
import { createAudio } from './audio.js';
import { createInput, takePressed } from './input.js';
import { BUTTONS, createRenderer } from './render.js';
import { createRandom } from './random.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas, renderer.toLogical);
const audio = createAudio();

const state = {
  screen: 'title', phase: 'aim', paused: false, help: false, muted: false,
  stones: [], trail: [], particles: [], counting: [],
  end: 1, scores: [0, 0], endScores: [[], []], hammer: 0, turnTeam: 1,
  thrownCount: [0, 0], aimAngle: 0, fineAim: 0, power: 0, spin: 1,
  message: '', subMessage: '', time: 0, phaseTimer: 0,
  sweepingStone: null, sweepIntensity: 0, lastEndResult: null, winner: -1,
  aiPlan: null, currentStone: null,
};

function say(message, sub = '') {
  state.message = message; state.subMessage = sub;
  status.textContent = message + (sub ? '. ' + sub : '');
}

function startEnd() {
  state.stones = []; state.trail = []; state.particles = []; state.counting = [];
  state.thrownCount = [0, 0]; state.currentStone = null; state.sweepingStone = null;
  state.turnTeam = 1 - state.hammer;
  beginTurn();
}

function beginTurn() {
  state.power = 0; state.fineAim = 0; state.sweepIntensity = 0;
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    say('Your stone', 'Aim with the mouse · Q/E curl · hold to charge weight');
  } else {
    state.phase = 'aiAim'; state.phaseTimer = 1.15;
    state.aiPlan = chooseShot(state.stones, 1, rng, {
      stonesLeft: MATCH.stonesPerEnd - state.thrownCount[1],
      hammer: state.hammer === 1,
    });
    state.aimAngle = state.aiPlan.angle;
    state.power = powerForSpeed(state.aiPlan.speed);
    state.spin = state.aiPlan.spin;
    const call = { draw: 'Ember calls a draw to the house…', guard: 'Ember calls a guard…',
      takeout: 'Ember calls the takeout!' }[state.aiPlan.kind];
    say(call, 'Watch the line — sweepers ready');
  }
}

function throwStone(angle, speed, spin) {
  state.trail = [];
  state.currentStone = deliver(state.stones, state.turnTeam, angle, speed, spin);
  state.thrownCount[state.turnTeam]++;
  state.phase = 'slide';
  state.sweepingStone = state.currentStone;
  audio.release();
  say(state.turnTeam === 0 ? 'Away she goes…' : 'Ember delivers…',
    state.turnTeam === 0 ? 'SWEEP: hold Space / mouse, or wiggle the mouse' : '');
}

function settleTurn() {
  const thrown = state.currentStone;
  const hogged = applyHogRule(state.stones, thrown);
  const shotNow = scoreEnd(state.stones);
  if (hogged) say('Hogged!', 'Short of the hog line untouched — stone removed');
  else if (thrown && !thrown.active) say('Through the house', 'That one sailed out of play');
  else if (shotNow.team === 0) say(`Aurora sits shot, counting ${shotNow.points}`, 'Gold would be yours if the end stopped now');
  else if (shotNow.team === 1) say(`Ember sits shot, counting ${shotNow.points}`, 'You need a draw around it — or take it out');
  else say('House is empty', 'First stone in sets the terms');
  state.phase = 'settle'; state.phaseTimer = 0.85;
  state.sweepIntensity = 0; state.sweepingStone = null;
  audio.setMotion(0, 0);
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastEndResult = result;
  state.counting = result.counting;
  state.endScores[0].push(result.team === 0 ? result.points : 0);
  state.endScores[1].push(result.team === 1 ? result.points : 0);
  if (result.team !== -1) {
    state.scores[result.team] += result.points;
    state.hammer = 1 - result.team;
  }
  audio.chime(result.team === 0);
  say(result.team === -1 ? 'Blank end' : `${TEAMS[result.team].name} scores ${result.points}`,
    `Aurora ${state.scores[0]} – ${state.scores[1]} Ember`);
  state.phase = 'endBanner'; state.phaseTimer = 3.2;
}

function afterEnd() {
  const played = state.endScores[0].length;
  if (played >= MATCH.ends && state.scores[0] !== state.scores[1]) {
    state.screen = 'over';
    state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
    say(state.winner === 0 ? 'Aurora wins the night' : 'Ember wins the night',
      `Final ${state.scores[0]} – ${state.scores[1]}`);
    return;
  }
  state.end = played + 1;
  if (played >= MATCH.ends) say('Tied — extra end!', 'Next score wins the night');
  startEnd();
}

function newMatch() {
  state.screen = 'play'; state.scores = [0, 0]; state.endScores = [[], []];
  state.end = 1; state.hammer = 0; state.winner = -1; state.lastEndResult = null;
  state.spin = 1;
  startEnd();
  say('End 1 — you hold the hammer', 'Ember throws first; you throw last');
}

function handleButton(id) {
  if (id === 'mute') state.muted = audio.toggleMute();
  else if (id === 'help') state.help = !state.help;
  else if (id === 'restart') { audio.unlock(); newMatch(); }
  else if (id === 'spinL') state.spin = -1;
  else if (id === 'spinR') state.spin = 1;
}

function update(dt) {
  state.time += dt;
  // Global keys.
  if (takePressed(input, 'KeyM')) state.muted = audio.toggleMute();
  if (takePressed(input, 'KeyH')) state.help = !state.help;
  if (takePressed(input, 'KeyP') || takePressed(input, 'Escape')) {
    if (state.phase === 'charge') { state.phase = 'aim'; state.power = 0; }
    else if (state.screen === 'play') state.paused = !state.paused;
  }
  if (takePressed(input, 'KeyR') && state.screen !== 'title') { audio.unlock(); newMatch(); }
  if (state.paused || state.help) { input.pressed.length = 0; return; }

  const clicked = takePressed(input, 'down');
  if (clicked) {
    audio.unlock();
    const b = BUTTONS.find((btn) => input.mouse.x >= btn.x && input.mouse.x <= btn.x + btn.w &&
      input.mouse.y >= btn.y && input.mouse.y <= btn.y + btn.h);
    if (b && state.screen !== 'title') { handleButton(b.id); input.pressed.length = 0; return; }
    if (state.screen === 'title') { newMatch(); input.pressed.length = 0; return; }
    if (state.screen === 'over') { input.pressed.length = 0; return; }
    if (state.phase === 'endBanner') { state.phaseTimer = Math.min(state.phaseTimer, 0.01); }
  }
  if (state.screen === 'title') {
    if (takePressed(input, 'Enter') || takePressed(input, 'Space')) { audio.unlock(); newMatch(); }
    input.pressed.length = 0;
    return;
  }
  if (state.screen === 'over') { input.pressed.length = 0; return; }

  if (takePressed(input, 'KeyQ')) state.spin = -1;
  if (takePressed(input, 'KeyE')) state.spin = 1;

  switch (state.phase) {
    case 'aim': {
      const dx = input.mouse.x - SHEET.cx, dy = SHEET.hackY - input.mouse.y;
      if (dy > 30) state.aimAngle = Math.max(-0.24, Math.min(0.24, Math.atan2(dx, dy)));
      if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) state.fineAim -= dt * 0.05;
      if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) state.fineAim += dt * 0.05;
      state.fineAim = Math.max(-0.06, Math.min(0.06, state.fineAim));
      state.power = 0.29; // preview at draw weight until charging
      if (clicked || takePressed(input, 'Space')) { state.phase = 'charge'; state.power = 0; }
      break;
    }
    case 'charge': {
      state.power = Math.min(1, state.power + dt / 1.5);
      if (takePressed(input, 'cancel')) { state.phase = 'aim'; state.power = 0; break; }
      const released = takePressed(input, 'up') || !input.keys.has('Space') && !input.mouseDown;
      if (released && state.power > 0.02) {
        throwStone(state.aimAngle + state.fineAim, speedForPower(state.power), state.spin);
      }
      break;
    }
    case 'aiAim': {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) throwStone(state.aiPlan.angle, state.aiPlan.speed, state.aiPlan.spin);
      break;
    }
    case 'slide': {
      let sweep = 0;
      if (state.turnTeam === 0) {
        const holding = input.mouseDown || input.keys.has('Space');
        sweep = holding ? Math.min(1, 0.72 + input.wiggle * 0.5) : input.wiggle * 0.85;
      } else if (aiWantsSweep(state.stones, state.currentStone)) {
        sweep = 0.9;
      }
      state.sweepIntensity += (sweep - state.sweepIntensity) * Math.min(1, dt * 10);
      input.wiggle *= Math.pow(0.02, dt); // wiggle energy fades fast
      const events = stepStones(state.stones, dt, { sweepId: state.currentStone.id, sweep: state.sweepIntensity });
      for (const ev of events) {
        audio.clack(ev.impact);
        for (let i = 0; i < 10; i++) {
          state.particles.push({ x: ev.x, y: ev.y, vx: (rng() - 0.5) * 130, vy: (rng() - 0.5) * 130,
            r: 1 + rng() * 2.2, life: 0.7 });
        }
      }
      if (state.sweepIntensity > 0.25 && state.currentStone.active) {
        state.trail.push({ x: state.currentStone.x, y: state.currentStone.y });
        if (state.trail.length > 260) state.trail.shift();
        for (let i = 0; i < 3; i++) {
          state.particles.push({
            x: state.currentStone.x + (rng() - 0.5) * 34, y: state.currentStone.y - 20 + (rng() - 0.5) * 14,
            vx: (rng() - 0.5) * 60, vy: -30 - rng() * 50, r: 1 + rng() * 2, life: 0.55 });
        }
      }
      const fastest = Math.max(0, ...state.stones.filter((s) => s.active).map(speedOf));
      audio.setMotion(fastest, state.sweepIntensity);
      if (allStopped(state.stones)) settleTurn();
      break;
    }
    case 'settle': {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        const total = state.thrownCount[0] + state.thrownCount[1];
        if (total >= MATCH.stonesPerEnd * 2) finishEnd();
        else {
          state.turnTeam = total % 2 === 0 ? 1 - state.hammer : state.hammer;
          beginTurn();
        }
      }
      break;
    }
    case 'endBanner': {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) afterEnd();
      break;
    }
    default: break;
  }
  // Particles always drift and fade.
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4; }
  state.particles = state.particles.filter((p) => p.life > 0);
  input.pressed.length = 0;
}

// Title backdrop: a house already telling a story.
stageShot(state, 'start');
state.screen = 'title';

if (shot) {
  stageShot(state, shot);
  const paint = () => { renderer.draw(state); renderer.draw(state); window.__shotReady = true; };
  if (renderer.auroraReady) paint();
  else {
    const wait = setInterval(() => { if (renderer.auroraReady) { clearInterval(wait); paint(); } }, 40);
    setTimeout(() => { clearInterval(wait); paint(); }, 4000);
  }
} else {
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) { update(STEP); acc -= STEP; }
    renderer.draw(state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
