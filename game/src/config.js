// Aurora Sheet — every tuning number and colour in one place.
// Logical playfield is 1280x720; the renderer scales it to the window.
export const FIELD = { width: 1280, height: 720 };

// The sheet, seen from above: hack at the bottom, house at the top.
export const SHEET = {
  left: 330, right: 770, top: 28, bottom: 692,
  cx: 550,                 // centre line x
  houseY: 185,             // tee / button centre y
  rings: [118, 79, 40, 15],// 12ft, 8ft, 4ft, button radii (px)
  hogY: 455,               // hog line
  backY: 60,               // back line
  hackY: 648,              // where stones are delivered from
};
export const STONE_R = 17;

export const MATCH = { ends: 4, stonesPerEnd: 6 }; // 6 stones a side, 4 ends (+ extra end if tied)

export const PHYSICS = {
  friction: 52,        // px/s^2 of ice friction
  curl: 13.5,           // lateral px/s^2 at full curl, grows as the stone slows
  restitution: 0.92,   // stone-on-stone bounciness
  stopSpeed: 4,        // below this a stone is at rest
  sweepFriction: 0.86, // sweeping multiplies friction by this (stone travels farther)
  sweepCurl: 0.35,      // sweeping multiplies curl by this (line straightens)
};

// Throw speed from the power meter (0..1). The named weights land near the ticks:
// guard ~0.13, draw to the button ~0.29, takeout weight ~0.44.
export function speedForPower(power) { return 135 + 335 * Math.pow(power, 1.12); }
export function powerForSpeed(speed) { return Math.pow(Math.max(0, (speed - 135) / 335), 1 / 1.12); }

export const TEAMS = [
  { id: 0, name: 'Aurora', short: 'AUR', handle: '#19d3c5', dark: '#0a7d74', glow: 'rgba(25,211,197,' },
  { id: 1, name: 'Ember', short: 'EMB', handle: '#ff7a45', dark: '#b34a1e', glow: 'rgba(255,122,69,' },
];

export const STEP = 1 / 60;
