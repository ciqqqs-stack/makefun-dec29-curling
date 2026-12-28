// Drawing only: game state in, pixels out. Aurora backdrop (generated art in
// assets/), a pre-rendered pebbled-ice sheet, granite stones with coloured handles,
// glass scoreboard panels, a house-zoom inset, brush trail and particles.
import { FIELD, MATCH, SHEET, STONE_R, TEAMS, speedForPower } from './config.js';
import { allStopped, cloneStones, deliver, distToButton, stepStones } from './physics.js';
import { createRandom } from './random.js';

export const BUTTONS = [
  { id: 'spinL', x: 852, y: 566, w: 92, h: 40, label: 'Q  ◀ curl' },
  { id: 'spinR', x: 1106, y: 566, w: 92, h: 40, label: 'curl ▶  E' },
  { id: 'mute', x: 852, y: 652, w: 104, h: 36, label: 'Sound: on' },
  { id: 'help', x: 966, y: 652, w: 104, h: 36, label: 'How to play' },
  { id: 'restart', x: 1080, y: 652, w: 118, h: 36, label: 'New match' },
];

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeIceTexture() {
  const w = SHEET.right - SHEET.left, h = SHEET.bottom - SHEET.top;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const rng = createRandom(20261229);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#dceef7'); grad.addColorStop(0.45, '#c4e2f2'); grad.addColorStop(1, '#a9cfe8');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  // Aurora sheen reflected in the ice.
  for (const [x, col] of [[70, 'rgba(25,211,197,0.13)'], [220, 'rgba(80,255,170,0.10)'], [360, 'rgba(120,90,255,0.10)']]) {
    const g = ctx.createRadialGradient(x, 60, 10, x, 60, 330);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  // Pebble: thousands of frozen droplets that make a stone curl.
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(90,140,180,0.14)';
    ctx.beginPath(); ctx.arc(rng() * w, rng() * h, 0.6 + rng() * 1.3, 0, 7); ctx.fill();
  }
  // Skate scratches and old slide paths.
  ctx.lineWidth = 1;
  for (let i = 0; i < 130; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + rng() * 0.13})`;
    const x = rng() * w, y = rng() * h, len = 20 + rng() * 130, a = (rng() - 0.5) * 0.5 - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len / 2 + (rng() - 0.5) * 14, y + Math.sin(a) * len / 2,
      x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  return c;
}

function makeStoneSprite(team) {
  const size = STONE_R * 2 + 10;
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  const ctx = c.getContext('2d'); ctx.scale(2, 2);
  const cx = size / 2, cy = size / 2;
  const rng = createRandom(700 + team.id);
  const grad = ctx.createRadialGradient(cx - 6, cy - 7, 3, cx, cy, STONE_R);
  grad.addColorStop(0, '#8d99a8'); grad.addColorStop(0.55, '#5d6875'); grad.addColorStop(1, '#39424e');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, STONE_R, 0, 7); ctx.fill();
  for (let i = 0; i < 260; i++) { // granite speckle
    const a = rng() * 7, r = Math.sqrt(rng()) * (STONE_R - 1.5);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(230,238,246,0.5)' : 'rgba(20,26,34,0.45)';
    ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.3, 1.3);
  }
  ctx.strokeStyle = 'rgba(240,248,255,0.55)'; ctx.lineWidth = 1.4; // running band highlight
  ctx.beginPath(); ctx.arc(cx, cy, STONE_R - 1, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
  // Coloured inset ring under the handle.
  ctx.fillStyle = team.handle;
  ctx.beginPath(); ctx.arc(cx, cy, 10.5, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(cx - 3, cy - 3.5, 6.5, 0, 7); ctx.fill();
  return c;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const ice = makeIceTexture();
  const sprites = TEAMS.map(makeStoneSprite);
  const aurora = new Image();
  let auroraReady = false;
  aurora.onload = () => { auroraReady = true; };
  aurora.src = './assets/aurora.webp';

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function panel(x, y, w, h) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(8,20,38,0.78)'; ctx.fill();
    ctx.restore();
    roundRect(ctx, x, y, w, h, 16);
    ctx.strokeStyle = 'rgba(120,220,255,0.28)'; ctx.lineWidth = 1.2; ctx.stroke();
  }

  function text(str, x, y, size, color = '#eaf6ff', align = 'left', weight = 600, font = FONT) {
    ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawHouse(cx, cy, scale) {
    const cols = ['#1d6fb8', '#f4f9fc', '#e8543f', '#f4f9fc'];
    SHEET.rings.forEach((r, i) => {
      ctx.beginPath(); ctx.arc(cx, cy, r * scale, 0, 7);
      ctx.fillStyle = cols[i]; ctx.fill();
      ctx.strokeStyle = 'rgba(30,70,110,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.beginPath(); ctx.arc(cx, cy, 4.5 * scale, 0, 7); ctx.fillStyle = '#123a5c'; ctx.fill();
  }

  function drawSheet(state) {
    const { left, right, top, bottom, cx, houseY, hogY, backY, hackY } = SHEET;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 6;
    roundRect(ctx, left - 8, top - 8, right - left + 16, bottom - top + 16, 14);
    ctx.fillStyle = '#0d2c47'; ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, left, top, right - left, bottom - top, 8); ctx.clip();
    ctx.drawImage(ice, left, top);
    drawHouse(cx, houseY, 1);
    // Lines: centre, tee, back, hog (the red one), hack footholds.
    ctx.strokeStyle = 'rgba(40,90,140,0.55)'; ctx.lineWidth = 2;
    line(cx, top, cx, bottom);
    line(left, houseY, right, houseY);
    line(left, backY, right, backY);
    ctx.strokeStyle = 'rgba(214,48,49,0.85)'; ctx.lineWidth = 5;
    line(left, hogY, right, hogY);
    ctx.fillStyle = 'rgba(20,50,80,0.8)';
    roundRect(ctx, cx - 26, hackY - 4, 20, 8, 3); ctx.fill();
    roundRect(ctx, cx + 6, hackY - 4, 20, 8, 3); ctx.fill();
    text('HOG LINE', right - 8, hogY - 13, 11, 'rgba(160,30,30,0.9)', 'right', 700);
    text('BACK LINE', right - 8, backY - 12, 11, 'rgba(40,90,140,0.9)', 'right', 700);
    // Polished brush trail: the swept path stays glossy behind the stone.
    if (state.trail.length > 1) {
      for (const [w, a] of [[38, 0.17], [24, 0.24], [11, 0.34]]) {
        ctx.beginPath();
        state.trail.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.strokeStyle = `rgba(190,255,240,${a})`;
        ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
      }
      // Brush strokes across the trail.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.4;
      for (let i = 2; i < state.trail.length; i += 2) {
        const p = state.trail[i], q = state.trail[i - 1];
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
        ctx.beginPath();
        ctx.moveTo(p.x - dy / d * 15, p.y + dx / d * 15);
        ctx.lineTo(p.x + dy / d * 15, p.y - dx / d * 15);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Board glow.
    roundRect(ctx, left - 8, top - 8, right - left + 16, bottom - top + 16, 14);
    ctx.strokeStyle = 'rgba(90,230,200,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  function drawStone(s, opts = {}) {
    if (!s.active) return;
    const team = TEAMS[s.team];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(10,30,50,0.35)';
    ctx.beginPath(); ctx.ellipse(3, 5, STONE_R, STONE_R * 0.82, 0, 0, 7); ctx.fill();
    if (opts.counting) {
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
      ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 0, STONE_R + 4, 0, 7); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    if (opts.shot) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(0, 0, STONE_R + 7, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
    const size = STONE_R * 2 + 10;
    ctx.drawImage(sprites[s.team], -size / 2, -size / 2, size, size);
    // Handle: a gooseneck bar that rotates as the stone turns.
    ctx.rotate(s.angle);
    ctx.strokeStyle = team.dark; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.quadraticCurveTo(0, -7, 9, 0); ctx.stroke();
    ctx.strokeStyle = team.handle; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.quadraticCurveTo(0, -7, 9, 0); ctx.stroke();
    ctx.fillStyle = '#f2f7fb';
    ctx.beginPath(); ctx.arc(0, -4.5, 2.6, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawBrushes(state) {
    const s = state.sweepingStone;
    if (!s || !s.active || state.sweepIntensity <= 0.03) return;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp < 8) return;
    const ux = s.vx / sp, uy = s.vy / sp, px = -uy, py = ux;
    for (const side of [-1, 1]) {
      const scrub = Math.sin(state.time * 34 + side * 2.2) * 9;
      const bx = s.x + ux * (STONE_R + 20) + px * side * 21 + ux * scrub * 0.4;
      const by = s.y + uy * (STONE_R + 20) + py * side * 21 + uy * scrub * 0.4;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.atan2(uy, ux));
      ctx.strokeStyle = 'rgba(240,248,255,0.9)'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(62, side * 30); ctx.stroke(); // handle
      roundRect(ctx, -7, -18, 14, 36, 5);
      ctx.fillStyle = TEAMS[s.team].handle; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; // bristles
      for (let i = -15; i <= 15; i += 5) { ctx.beginPath(); ctx.moveTo(-7, i); ctx.lineTo(-15, i + scrub * 0.3); ctx.stroke(); }
      ctx.restore();
    }
    // Frost spray.
    for (const p of state.particles) {
      ctx.fillStyle = `rgba(230,250,255,${Math.max(0, p.life)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    }
  }

  function previewPath(state) {
    const sim = cloneStones(state.stones);
    const thrown = deliver(sim, state.turnTeam, state.aimAngle, speedForPower(state.power), state.spin);
    const pts = [{ x: thrown.x, y: thrown.y }];
    for (let i = 0; i < 60 * 12 && !allStopped(sim); i++) {
      stepStones(sim, 1 / 60);
      if (i % 7 === 0) pts.push({ x: thrown.x, y: thrown.y });
      if (!thrown.active) break;
    }
    pts.push({ x: thrown.x, y: thrown.y });
    return pts;
  }

  function drawAim(state) {
    if (state.screen !== 'play') return;
    const aiming = state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim';
    if (!aiming) return;
    const team = TEAMS[state.turnTeam];
    // Ghost stone in the hack.
    drawStone({ team: state.turnTeam, x: SHEET.cx, y: SHEET.hackY, angle: state.spin * 0.5, active: true });
    const pts = previewPath(state);
    pts.forEach((p, i) => {
      if (i === 0) return;
      const t = i / pts.length;
      ctx.fillStyle = team.glow + (0.85 - t * 0.55) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.6 - t * 2.2, 0, 7); ctx.fill();
    });
    const end = pts[pts.length - 1];
    ctx.strokeStyle = team.handle; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(end.x, end.y, STONE_R, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(end.x, end.y, 3, 0, 7); ctx.fillStyle = team.handle; ctx.fill();
    // Broom target where the skip stands.
    const tx = SHEET.cx + Math.sin(state.aimAngle) * 300, ty = SHEET.hackY - Math.cos(state.aimAngle) * 300;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    line(tx - 9, ty, tx + 9, ty); line(tx, ty - 9, tx, ty + 9);
  }

  function hammerIcon(x, y, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
    ctx.fillStyle = color;
    roundRect(ctx, -11, -6, 22, 10, 3); ctx.fill();
    roundRect(ctx, -2.5, 3, 5, 15, 2); ctx.fill();
    ctx.restore();
  }

  function drawLeftPanel(state) {
    panel(24, 24, 282, 672);
    text('AURORA', 165, 66, 40, '#aef3e4', 'center', 700, SERIF);
    text('S H E E T', 165, 102, 25, '#eaf6ff', 'center', 700, SERIF);
    text('curling under the northern lights', 165, 128, 12.5, 'rgba(190,225,250,0.85)', 'center', 500);
    // Team rows.
    TEAMS.forEach((team, i) => {
      const y = 176 + i * 58;
      roundRect(ctx, 44, y - 24, 242, 48, 10);
      ctx.fillStyle = state.turnTeam === i && state.screen === 'play' ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.beginPath(); ctx.arc(68, y, 12, 0, 7); ctx.fillStyle = team.handle; ctx.fill();
      text(team.name + (i === 0 ? '  (you)' : '  (AI skip)'), 90, y - 8, 17, '#fff', 'left', 700);
      text(state.hammer === i ? 'has the hammer (last stone)' : 'throws first', 90, y + 13, 11.5, 'rgba(190,225,250,0.9)');
      if (state.hammer === i) hammerIcon(220, y - 2, '#ffd94d');
      text(String(state.scores[i]), 272, y, 30, '#fff', 'right', 800);
    });
    // Ends grid, in the spirit of a club scoreboard.
    const cols = Math.max(MATCH.ends, state.endScores[0].length);
    const gx = 44, gy = 318, cw = Math.min(44, 242 / (cols + 1.4)), rh = 30;
    text('END', gx + 4, gy, 11, 'rgba(190,225,250,0.9)', 'left', 700);
    for (let e = 0; e < cols; e++) {
      const x = gx + 52 + e * cw + cw / 2;
      if (e + 1 === state.end && state.screen === 'play') {
        roundRect(ctx, x - cw / 2 + 2, gy - 14, cw - 4, rh * 3 - 2, 6);
        ctx.fillStyle = 'rgba(255,217,77,0.16)'; ctx.fill();
      }
      text(String(e + 1), x, gy, 13, '#eaf6ff', 'center', 700);
    }
    text('TOT', gx + 52 + cols * cw + 20, gy, 11, 'rgba(190,225,250,0.9)', 'center', 700);
    TEAMS.forEach((team, i) => {
      const y = gy + rh * (i + 1);
      text(team.short, gx + 4, y, 13, team.handle, 'left', 800);
      for (let e = 0; e < cols; e++) {
        const v = state.endScores[i][e];
        text(v === undefined ? '·' : String(v), gx + 52 + e * cw + cw / 2, y, 15,
          v > 0 ? '#ffd94d' : 'rgba(220,240,255,0.75)', 'center', 700);
      }
      text(String(state.scores[i]), gx + 52 + cols * cw + 20, y, 16, '#fff', 'center', 800);
    });
    // Stones still to throw this end.
    text('STONES LEFT THIS END', 44, 448, 11, 'rgba(190,225,250,0.9)', 'left', 700);
    TEAMS.forEach((team, i) => {
      const y = 474 + i * 30;
      text(team.short, 44, y, 12, team.handle, 'left', 800);
      for (let sIdx = 0; sIdx < MATCH.stonesPerEnd; sIdx++) {
        const x = 96 + sIdx * 30;
        ctx.beginPath(); ctx.arc(x, y, 10, 0, 7);
        ctx.fillStyle = sIdx < MATCH.stonesPerEnd - state.thrownCount[i] ? team.handle : 'rgba(255,255,255,0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      }
    });
    text('HOW IT SCORES', 44, 548, 11, 'rgba(190,225,250,0.9)', 'left', 700);
    const lines = ['Closest stone to the button wins the end;',
      'that team scores 1 for every stone nearer',
      'than the opponent’s best. Hammer (last',
      'stone) passes to the team that did not score.'];
    lines.forEach((l, i) => text(l, 44, 572 + i * 19, 12.5, 'rgba(225,242,255,0.88)', 'left', 500));
  }

  function drawRightPanel(state) {
    panel(800, 24, 456, 672);
    text(`END ${state.end} OF ${Math.max(MATCH.ends, state.end)}`, 1028, 58, 26, '#fff', 'center', 800);
    const turn = state.screen === 'play' && state.phase === 'endBanner' ? 'End complete'
      : state.screen === 'play'
      ? (state.turnTeam === 0 ? 'Your stone — Aurora to throw' : 'Ember to throw…')
      : 'Aurora vs Ember';
    text(turn, 1028, 88, 15, TEAMS[state.turnTeam].handle, 'center', 700);
    text(`Hammer: ${TEAMS[state.hammer].name}   ·   Score ${state.scores[0]} – ${state.scores[1]}`,
      1028, 112, 13.5, 'rgba(210,235,255,0.95)', 'center', 600);
    // House zoom inset.
    const zx = 1028, zy = 262, zr = 102, zs = 0.82;
    ctx.save();
    ctx.beginPath(); ctx.arc(zx, zy, zr, 0, 7); ctx.clip();
    ctx.fillStyle = '#cfe7f5'; ctx.fillRect(zx - zr, zy - zr, zr * 2, zr * 2);
    drawHouse(zx, zy, zs);
    ctx.strokeStyle = 'rgba(40,90,140,0.5)'; ctx.lineWidth = 1.5;
    line(zx, zy - zr, zx, zy + zr); line(zx - zr, zy, zx + zr, zy);
    for (const s of state.stones) {
      if (!s.active) continue;
      const x = zx + (s.x - SHEET.cx) * zs, y = zy + (s.y - SHEET.houseY) * zs;
      if (Math.hypot(x - zx, y - zy) > zr + 14) continue;
      ctx.save(); ctx.translate(x, y); ctx.scale(zs, zs); ctx.translate(-s.x, -s.y);
      drawStone(s, { counting: state.counting.includes(s.id) });
      ctx.restore();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(zx, zy, zr, 0, 7);
    ctx.strokeStyle = 'rgba(120,220,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    text('HOUSE ZOOM', zx, zy - zr - 13, 11, 'rgba(190,225,250,0.9)', 'center', 700);
    // Shot call / message.
    roundRect(ctx, 828, 378, 400, 54, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
    text(state.message || '', 1028, 397, 16.5, '#fff', 'center', 700);
    text(state.subMessage || '', 1028, 419, 12.5, 'rgba(200,230,250,0.9)', 'center', 500);
    // Weight meter with curling's named weights.
    text('WEIGHT', 828, 456, 11, 'rgba(190,225,250,0.9)', 'left', 700);
    const mx = 828, mw = 400, my = 472;
    roundRect(ctx, mx, my, mw, 20, 10);
    const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grad.addColorStop(0, '#2b7fb8'); grad.addColorStop(0.32, '#19d3c5');
    grad.addColorStop(0.55, '#ffd94d'); grad.addColorStop(1, '#ff5a45');
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    if (state.power > 0) {
      ctx.save(); roundRect(ctx, mx, my, mw, 20, 10); ctx.clip();
      ctx.fillStyle = grad; ctx.fillRect(mx, my, mw * state.power, 20); ctx.restore();
    }
    for (const [p, label] of [[0.13, 'GUARD'], [0.29, 'DRAW'], [0.44, 'TAKEOUT']]) {
      const x = mx + mw * p;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; line(x, my - 4, x, my + 24);
      text(label, x, my + 38, 10.5, 'rgba(220,242,255,0.95)', 'center', 700);
    }
    // Spin selector.
    text('CURL', 1028, 548, 11, 'rgba(190,225,250,0.9)', 'center', 700);
    text(state.spin < 0 ? '◀◀ bending left' : 'bending right ▶▶', 1028, 586, 15,
      TEAMS[state.turnTeam].handle, 'center', 700);
    // Sweep meter.
    if (state.phase === 'slide') {
      text(state.turnTeam === 0 ? 'SWEEP!  hold SPACE / mouse — or wiggle!' : 'Ember sweeping…',
        1028, 626, 14, '#aef3e4', 'center', 800);
      roundRect(ctx, 928, 640, 200, 8, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
      roundRect(ctx, 928, 640, 200 * state.sweepIntensity, 8, 4);
      ctx.fillStyle = '#19d3c5'; ctx.fill();
    }
    // Buttons.
    for (const b of BUTTONS) {
      const active = (b.id === 'spinL' && state.spin < 0) || (b.id === 'spinR' && state.spin > 0);
      roundRect(ctx, b.x, b.y, b.w, b.h, 9);
      ctx.fillStyle = active ? 'rgba(25,211,197,0.35)' : 'rgba(255,255,255,0.09)'; ctx.fill();
      ctx.strokeStyle = active ? '#19d3c5' : 'rgba(160,210,240,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
      const label = b.id === 'mute' ? (state.muted ? 'Sound: off' : 'Sound: on') : b.label;
      text(label, b.x + b.w / 2, b.y + b.h / 2, 13, '#eaf6ff', 'center', 700);
    }
  }

  function banner(lines, accent = '#aef3e4') {
    const w = 560, h = 92 + lines.length * 30;
    const x = SHEET.cx - w / 2, y = 330 - h / 2;
    panel(x, y, w, h);
    lines.forEach((l, i) => {
      if (i === 0) text(l, SHEET.cx, y + 46, 34, accent, 'center', 800, SERIF);
      else text(l, SHEET.cx, y + 78 + i * 29, 16, '#eaf6ff', 'center', 600);
    });
  }

  function draw(state) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#06121f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (auroraReady) ctx.drawImage(aurora, 0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = 'rgba(4,14,28,0.42)'; ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawLeftPanel(state);
    drawSheet(state);
    drawAim(state);
    const shot = state.stones.filter((s) => s.active && distToButton(s) <= SHEET.rings[0] + STONE_R)
      .sort((a, b) => distToButton(a) - distToButton(b))[0];
    for (const s of state.stones) {
      drawStone(s, { counting: state.counting.includes(s.id), shot: shot && s.id === shot.id && state.phase !== 'slide' });
    }
    drawBrushes(state);
    drawRightPanel(state);
    if (state.screen === 'title') {
      banner(['AURORA SHEET', 'Four ends against Ember, the AI skip.',
        'Mouse aims · hold & release sets the weight · Q / E choose curl',
        'While your stone slides, sweep to carry it farther and straighter.',
        'Click or press Enter to step onto the ice'], '#aef3e4');
    } else if (state.screen === 'over') {
      banner([state.winner === 0 ? 'AURORA TAKES THE NIGHT' : 'EMBER TAKES THE NIGHT',
        `Final score  ${state.scores[0]} – ${state.scores[1]}  after ${state.endScores[0].length} ends`,
        state.winner === 0 ? 'The lights dance for you. Well curled.' : 'Ember read the ice better tonight.',
        'Press R or New match to play again'],
        state.winner === 0 ? '#19d3c5' : '#ff7a45');
    } else if (state.phase === 'endBanner' && state.lastEndResult) {
      const r = state.lastEndResult;
      banner([r.team === -1 ? 'BLANK END' : `${TEAMS[r.team].name.toUpperCase()} SCORES ${r.points}`,
        r.team === -1 ? 'No stone in the house — hammer stays put.'
          : `Gold-ringed stones count. Hammer passes to ${TEAMS[state.hammer].name}.`,
        `Score  Aurora ${state.scores[0]} – ${state.scores[1]} Ember`],
        r.team === 1 ? '#ff7a45' : '#aef3e4');
    }
    if (state.help) {
      banner(['HOW TO PLAY',
        'Aim with the mouse (A / D fine-tune). Q / E pick curl direction.',
        'Hold mouse or Space to charge weight, release to deliver.',
        'The dotted line is the true path at this weight — trust it.',
        'Sweep (hold Space / mouse, or wiggle) to extend & straighten.',
        'Guard early, draw behind it, take out Ember’s shot stone.',
        'Short of the hog line untouched = removed. H closes this.']);
    }
    if (state.paused) banner(['PAUSED', 'Press P to resume']);
  }

  return { draw, toLogical, get auroraReady() { return auroraReady; } };
}
