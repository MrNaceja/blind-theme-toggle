/**
 * Physics of the blind cord. Pure: no DOM, no timers.
 *
 * Two layers, deliberately separate:
 *  - `pull` (dy): one scalar, how much cord was pulled out. It comes from the hand while
 *    held and from a spring when released. Light, limit and theme switch read only this,
 *    so the swing of the cord never changes them.
 *  - the chain: a Verlet rope hanging from the anchor. Its links stretch with `pull`
 *    (spread over the links above the held point) and the rest hangs free.
 *
 * Coordinates are local to the anchor: x grows right, y grows down, the rope rests along
 * (0, 0) to (0, REST_LENGTH).
 */

// Feel: everything that shapes the gesture lives in this block.
const LIMIT = 96; // px of pull that commits the theme
const MAX_PULL = 150; // visual ceiling: resistance makes the pull approach it asymptotically
const UP_MAX = 14; // how far the cord can be pushed above rest
const SWAY_MAX = 28; // lateral amplitude of the hand while dragging
const REST_LENGTH = 120;
const SLIT_MAX = 14; // height of the opening at the limit
const STEP = 1 / 120; // fixed time step

// Pull release: underdamped spring, damping ratio ~0.63 gives ~8% overshoot.
const SPRING = { stiffness: 280, damping: 21 };
// Reduced motion: critically damped or more, so there is no oscillation.
const SPRING_REDUCED = { stiffness: 300, damping: 36 };
const SPRING_X_REDUCED = { stiffness: 300, damping: 40 };
// Latch kick: short, small and quickly damped.
const KICK = { stiffness: 1400, damping: 18.7, engage: -200, release: 140 };
const PULSE = { stiffness: 900, damping: 15, engage: 9, release: -5 };
const VELOCITY_SMOOTHING = 0.35;

// Chain.
const LINKS = 14;
const LINK_LENGTH = REST_LENGTH / LINKS;
const MIN_LINK = LINK_LENGTH * 0.25;
const GRAVITY = 2600; // px/s2
const AIR = 0.978; // vertical velocity kept per step: higher bounces longer
const AIR_SIDE = 0.95; // same, sideways: lower calms the swing sooner
const ITERATIONS = 20; // constraint passes per step
const BEND = 0.05; // how strongly each node is pulled in line with its neighbours (0 = limp)
const PENDANT_INVERSE_MASS = 0.5; // lighter correction on the pendant: it hangs heavy
const SPREAD_RATE = 0.1; // how fast the stretch moves between links when re-gripping

type Blind = {
  dy: number; // pull
  vy: number;
  dx: number; // lateral hand offset (held) / straight-rope sway (reduced motion)
  vx: number;
  kick: number;
  kickV: number;
  pulse: number;
  pulseV: number;
  held: boolean;
  targetDy: number;
  targetDx: number;
  latched: boolean;
  engageCount: number;
  reduced: boolean;
  accumulator: number;
  // chain
  xs: number[];
  ys: number[];
  prevXs: number[];
  prevYs: number[];
  spread: number[]; // per link: share of `pull` this link absorbs (sums to 1)
  grip: number; // node index held (or last held)
  gripX: number;
  gripY: number;
  gripPull: number;
};

type Light = {
  open: number; // 0..1, how much of the slit is open
  slit: number; // px of slit height
  intensity: number; // 0..1
  reach: number; // px of halo
};

function straightLine(b: Blind) {
  for (let i = 0; i <= LINKS; i++) {
    b.xs[i] = b.prevXs[i] = 0;
    b.ys[i] = b.prevYs[i] = i * LINK_LENGTH;
  }
}

function spreadOver(grip: number) {
  return Array.from({ length: LINKS }, (_, i) => (i < grip ? 1 / grip : 0));
}

function createBlind(): Blind {
  const b: Blind = {
    dy: 0,
    vy: 0,
    dx: 0,
    vx: 0,
    kick: 0,
    kickV: 0,
    pulse: 0,
    pulseV: 0,
    held: false,
    targetDy: 0,
    targetDx: 0,
    latched: false,
    engageCount: 0,
    reduced: false,
    accumulator: 0,
    xs: [],
    ys: [],
    prevXs: [],
    prevYs: [],
    spread: spreadOver(LINKS),
    grip: LINKS,
    gripX: 0,
    gripY: REST_LENGTH,
    gripPull: 0,
  };
  straightLine(b);
  return b;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

// Hand travel -> pull. 1:1 up to LIMIT, then growing resistance.
function resist(raw: number) {
  const range = MAX_PULL - LIMIT;
  if (raw >= LIMIT) return LIMIT + range * (1 - Math.exp(-(raw - LIMIT) / range));
  if (raw >= 0) return raw;
  return -UP_MAX * (1 - Math.exp(raw / UP_MAX));
}

// Inverse of `resist`, so a cord caught mid-return does not jump.
function unresist(pull: number) {
  const range = MAX_PULL - LIMIT;
  if (pull >= LIMIT)
    return LIMIT - range * Math.log(1 - Math.min(pull - LIMIT, range - 0.01) / range);
  if (pull >= 0) return pull;
  return UP_MAX * Math.log(1 + Math.max(pull, -UP_MAX + 0.01) / UP_MAX);
}

function swing(raw: number) {
  return SWAY_MAX * Math.tanh(raw / SWAY_MAX);
}

/** Start holding the chain at `node` (1..LINKS). The node does not jump to the hand. */
function grab(b: Blind, node: number) {
  b.grip = clamp(Math.round(node), 1, LINKS);
  b.gripX = b.xs[b.grip];
  b.gripY = b.ys[b.grip];
  b.gripPull = b.dy;
  b.dx = b.vx = b.targetDx = 0;
  b.targetDy = b.dy;
  b.held = true;
}

function moveChain(b: Blind) {
  const grip = b.grip;
  const held = b.held;

  // Stretch shares glide toward the links above the grip.
  const target = spreadOver(grip);
  for (let i = 0; i < LINKS; i++) b.spread[i] += (target[i] - b.spread[i]) * SPREAD_RATE;

  const gravityStep = GRAVITY * STEP * STEP;
  for (let i = 1; i <= LINKS; i++) {
    const vx = (b.xs[i] - b.prevXs[i]) * AIR_SIDE;
    const vy = (b.ys[i] - b.prevYs[i]) * AIR;
    b.prevXs[i] = b.xs[i];
    b.prevYs[i] = b.ys[i];
    b.xs[i] += vx;
    b.ys[i] += vy + gravityStep;
    // A perfectly vertical fold has no sideways direction to open into: nudge it.
    if (b.ys[i] < b.ys[i - 1]) b.xs[i] += i % 2 ? 0.05 : -0.05;
  }

  const pinned = (i: number) => i === 0 || (held && i === grip);
  const place = () => {
    b.xs[0] = 0;
    b.ys[0] = 0;
    if (held) {
      b.xs[grip] = b.gripX + b.dx;
      b.ys[grip] = b.gripY + (b.dy - b.gripPull) + b.kick;
    }
  };
  place();

  for (let pass = 0; pass < ITERATIONS; pass++) {
    // Alternate the sweep direction so the pull travels both ways along the chain.
    for (let n = 0; n < LINKS; n++) {
      const i = pass % 2 === 0 ? n : LINKS - 1 - n;
      const length = Math.max(MIN_LINK, LINK_LENGTH + b.dy * b.spread[i]);
      const dx = b.xs[i + 1] - b.xs[i];
      const dy = b.ys[i + 1] - b.ys[i];
      const distance = Math.hypot(dx, dy) || 1e-6;
      const error = (distance - length) / distance;
      const wa = pinned(i) ? 0 : 1;
      const wb = pinned(i + 1) ? 0 : i + 1 === LINKS ? PENDANT_INVERSE_MASS : 1;
      const total = wa + wb;
      if (total === 0) continue;
      b.xs[i] += (dx * error * wa) / total;
      b.ys[i] += (dy * error * wa) / total;
      b.xs[i + 1] -= (dx * error * wb) / total;
      b.ys[i + 1] -= (dy * error * wb) / total;
    }
    // Bend stiffness: curves, never corners.
    for (let i = 1; i < LINKS; i++) {
      if (pinned(i)) continue;
      b.xs[i] += ((b.xs[i - 1] + b.xs[i + 1]) / 2 - b.xs[i]) * BEND;
      b.ys[i] += ((b.ys[i - 1] + b.ys[i + 1]) / 2 - b.ys[i]) * BEND;
    }
    place();
  }
}

// Reduced motion: the rope is a straight line to the pendant, no waves.
function moveStraight(b: Blind) {
  const endX = b.dx;
  const endY = REST_LENGTH + b.dy;
  for (let i = 0; i <= LINKS; i++) {
    b.xs[i] = b.prevXs[i] = (endX * i) / LINKS;
    b.ys[i] = b.prevYs[i] = (endY * i) / LINKS;
  }
}

function stepOnce(b: Blind) {
  const spring = b.reduced ? SPRING_REDUCED : SPRING;

  if (b.held) {
    const nextVy = (b.targetDy - b.dy) / STEP;
    const nextVx = (b.targetDx - b.dx) / STEP;
    b.vy += (nextVy - b.vy) * VELOCITY_SMOOTHING;
    b.vx += (nextVx - b.vx) * VELOCITY_SMOOTHING;
    b.dy = b.targetDy;
    b.dx = b.targetDx;

    const isLatched = b.dy >= LIMIT;
    if (isLatched !== b.latched) {
      b.latched = isLatched;
      if (!b.reduced) {
        b.kickV += isLatched ? KICK.engage : KICK.release;
        b.pulseV += isLatched ? PULSE.engage : PULSE.release;
        if (isLatched) b.engageCount++;
      }
    }
  } else {
    b.latched = false;
    b.vy += (-spring.stiffness * b.dy - spring.damping * b.vy) * STEP;
    b.vy = clamp(b.vy, -2600, 2600);
    b.dy += b.vy * STEP;
    // The hand is gone: lateral offset only matters for the straight reduced-motion rope.
    b.vx += (-SPRING_X_REDUCED.stiffness * b.dx - SPRING_X_REDUCED.damping * b.vx) * STEP;
    b.dx += b.vx * STEP;
  }

  b.kickV += (-KICK.stiffness * b.kick - KICK.damping * b.kickV) * STEP;
  b.kick += b.kickV * STEP;
  b.pulseV += (-PULSE.stiffness * b.pulse - PULSE.damping * b.pulseV) * STEP;
  b.pulse += b.pulseV * STEP;

  if (b.reduced) moveStraight(b);
  else moveChain(b);
}

function advance(b: Blind, seconds: number) {
  b.accumulator += seconds;
  while (b.accumulator >= STEP) {
    stepOnce(b);
    b.accumulator -= STEP;
  }
}

function isResting(b: Blind) {
  if (
    b.held ||
    Math.abs(b.dy) > 0.02 ||
    Math.abs(b.vy) > 0.5 ||
    Math.abs(b.dx) > 0.02 ||
    Math.abs(b.vx) > 0.5 ||
    Math.abs(b.kick) > 0.02 ||
    Math.abs(b.kickV) > 0.5 ||
    Math.abs(b.pulse) > 0.002
  ) {
    return false;
  }
  for (let i = 1; i <= LINKS; i++) {
    const speed = Math.abs(b.xs[i] - b.prevXs[i]) + Math.abs(b.ys[i] - b.prevYs[i]);
    if (speed > 0.01 || Math.abs(b.xs[i]) > 0.3) return false;
  }
  return true;
}

function snapToRest(b: Blind) {
  b.dy = b.vy = b.dx = b.vx = b.kick = b.kickV = b.pulse = b.pulseV = 0;
  b.accumulator = 0;
  b.spread = spreadOver(b.grip);
  // Freeze where it hangs (gravity stretches the chain a hair); only the sideways residue is dropped.
  for (let i = 1; i <= LINKS; i++) {
    b.xs[i] = b.prevXs[i] = 0;
    b.prevYs[i] = b.ys[i];
  }
}

function readLight(b: Blind): Light {
  const pull = Math.max(0, b.dy / LIMIT);
  const open = Math.min(pull, 1);
  const over = Math.min(Math.max(pull - 1, 0) / ((MAX_PULL - LIMIT) / LIMIT), 1);
  return {
    open,
    slit: SLIT_MAX * open,
    intensity: clamp(open ** 1.5 * 0.85 + over * 0.15 + b.pulse, 0, 1),
    reach: 36 + 190 * open + 120 * over,
  };
}

function pendantPosition(b: Blind) {
  return { x: b.xs[LINKS], y: b.ys[LINKS] };
}

// Tilt of the last link, in degrees, so the pendant follows the cord.
function pendantTilt(b: Blind) {
  const dx = b.xs[LINKS] - b.xs[LINKS - 1];
  const dy = b.ys[LINKS] - b.ys[LINKS - 1];
  return (-Math.atan2(dx, dy) * 180) / Math.PI;
}

/** Closest node (1..LINKS) to a point in anchor coordinates, and its distance. */
function nearestNode(b: Blind, x: number, y: number) {
  let best = LINKS;
  let bestDistance = Infinity;
  for (let i = 1; i <= LINKS; i++) {
    const d = Math.hypot(b.xs[i] - x, b.ys[i] - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  }
  return { node: best, distance: bestDistance };
}

/** Distance from a point to the rope polyline, in px. */
function distanceToRope(b: Blind, x: number, y: number) {
  let best = Infinity;
  for (let i = 0; i < LINKS; i++) {
    const ax = b.xs[i];
    const ay = b.ys[i];
    const sx = b.xs[i + 1] - ax;
    const sy = b.ys[i + 1] - ay;
    const t = clamp(((x - ax) * sx + (y - ay) * sy) / (sx * sx + sy * sy || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - (ax + sx * t), y - (ay + sy * t)));
  }
  return best;
}

export {
  LIMIT,
  LINKS,
  advance,
  createBlind,
  distanceToRope,
  grab,
  isResting,
  nearestNode,
  pendantPosition,
  pendantTilt,
  readLight,
  resist,
  snapToRest,
  swing,
  unresist,
};
export type { Blind, Light };
