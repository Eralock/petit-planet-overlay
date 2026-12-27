export type PetState =
  | "idle"
  | "walk"
  | "run"
  | "sit"
  | "sleep"
  | "drag"
  | "happy"
  | "eat";

export type PetBehavior = "auto" | "sit" | "sleep";

export type PetExpression =
  | "normal"
  | "blink"
  | "happy"
  | "surprised"
  | "sleep"
  | "eat";

export type PetAction =
  | "pet"
  | "feed"
  | "sit"
  | "sleep"
  | "run"
  | "auto"
  | "drag-start"
  | "drag-end";

export interface PetSettings {
  enabled: boolean;
  scale: number;
  speed: number;
  clickThrough: boolean;
  behavior: PetBehavior;
}

export interface WorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PetMotion {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  state: PetState;
  expression: PetExpression;
  stateElapsedMs: number;
  stateDurationMs: number;
  blinkTimerMs: number;
  blinkRemainingMs: number;
  happyRemainingMs: number;
  eatRemainingMs: number;
  dragTiltDeg: number;
  lastInteractionMs: number;
}

export const PET_WINDOW_SIZE = 180;

export const DEFAULT_PET_SETTINGS: PetSettings = {
  enabled: true,
  scale: 1,
  speed: 1,
  clickThrough: false,
  behavior: "auto",
};

const AUTO_TRANSITIONS: ReadonlyArray<{
  state: Exclude<PetState, "drag" | "happy" | "eat">;
  weight: number;
  minMs: number;
  maxMs: number;
}> = [
  { state: "idle", weight: 2.0, minMs: 2000, maxMs: 5000 },
  { state: "walk", weight: 3.0, minMs: 3000, maxMs: 7000 },
  { state: "run", weight: 1.2, minMs: 2000, maxMs: 4000 },
  { state: "sit", weight: 1.6, minMs: 4000, maxMs: 9000 },
  { state: "sleep", weight: 1.1, minMs: 6000, maxMs: 14000 },
];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

function randomRange(
  min: number,
  max: number,
  rng: () => number = Math.random,
): number {
  return min + rng() * (max - min);
}

export function clampPetSettings(partial: Partial<PetSettings>): PetSettings {
  const merged: PetSettings = { ...DEFAULT_PET_SETTINGS, ...partial };
  const behavior: PetBehavior =
    merged.behavior === "sit" || merged.behavior === "sleep"
      ? merged.behavior
      : "auto";
  return {
    enabled: Boolean(merged.enabled),
    scale: Math.round(clamp(merged.scale, 0.65, 1.35) * 100) / 100,
    speed: Math.round(clamp(merged.speed, 0.5, 1.8) * 100) / 100,
    clickThrough: Boolean(merged.clickThrough),
    behavior,
  };
}

export function getGroundY(workArea: WorkArea, petSize: number): number {
  return Math.max(workArea.y, workArea.y + workArea.height - petSize);
}

export function createInitialMotion(
  workArea: WorkArea,
  petSize: number = PET_WINDOW_SIZE,
  rng: () => number = Math.random,
): PetMotion {
  const margin = 24;
  const maxX = Math.max(workArea.x, workArea.x + workArea.width - petSize);
  const startX = clamp(
    workArea.x + workArea.width - petSize - margin,
    workArea.x,
    maxX,
  );
  return {
    x: startX,
    y: getGroundY(workArea, petSize),
    vx: 0,
    vy: 0,
    facing: -1,
    state: "idle",
    expression: "normal",
    stateElapsedMs: 0,
    stateDurationMs: randomRange(2200, 4800, rng),
    blinkTimerMs: randomRange(2600, 5800, rng),
    blinkRemainingMs: 0,
    happyRemainingMs: 0,
    eatRemainingMs: 0,
    dragTiltDeg: 0,
    lastInteractionMs: Date.now(),
  };
}

function pickNextAutoState(
  current: PetState,
  rng: () => number,
  hunger: number = 100,
): { state: Exclude<PetState, "drag" | "happy" | "eat">; durationMs: number } {
  const pool = AUTO_TRANSITIONS.filter((item) => item.state !== current);
  const candidates = pool.length > 0 ? pool : AUTO_TRANSITIONS;
  const isHungry = hunger < 25;
  const weighted = candidates.map((item) => {
    let weight = item.weight;
    if (isHungry && item.state === "sit") weight += 0.9;
    if (isHungry && item.state === "sleep") weight += 0.8;
    return { ...item, weight };
  });
  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * totalWeight;
  let picked = weighted[0];
  for (const item of weighted) {
    if (roll < item.weight) {
      picked = item;
      break;
    }
    roll -= item.weight;
  }
  return {
    state: picked.state,
    durationMs: randomRange(picked.minMs, picked.maxMs, rng),
  };
}

function resolveExpression(
  state: PetState,
  happyRemainingMs: number,
  blinkRemainingMs: number,
  eatRemainingMs: number,
): PetExpression {
  if (state === "drag") return "surprised";
  if (state === "eat" || eatRemainingMs > 0) return "eat";
  if (happyRemainingMs > 0 || state === "happy") return "happy";
  if (state === "sleep") return "sleep";
  if (blinkRemainingMs > 0) return "blink";
  return "normal";
}

export function stepPetMotion(
  motion: PetMotion,
  dtMs: number,
  workArea: WorkArea,
  petSize: number,
  settings: PetSettings,
  rng: () => number = Math.random,
  hunger: number = 100,
): PetMotion {
  const safeDt = clamp(dtMs, 0, 100);
  const dtSec = safeDt / 1000;
  const groundY = getGroundY(workArea, petSize);
  const maxX = Math.max(workArea.x, workArea.x + workArea.width - petSize);

  let state = motion.state;
  let stateElapsedMs = motion.stateElapsedMs + safeDt;
  let stateDurationMs = motion.stateDurationMs;
  let blinkTimerMs = motion.blinkTimerMs;
  let blinkRemainingMs = Math.max(0, motion.blinkRemainingMs - safeDt);
  let happyRemainingMs = Math.max(0, motion.happyRemainingMs - safeDt);
  let eatRemainingMs = Math.max(0, motion.eatRemainingMs - safeDt);
  let facing = motion.facing;
  let x = motion.x;
  let y = motion.y;
  let vx = motion.vx;
  let vy = motion.vy;
  let dragTiltDeg = motion.dragTiltDeg;

  // Drag keeps position driven by pointer and smoothly damps pendulum tilt
  if (state === "drag") {
    const decay = Math.exp(-safeDt / 110);
    dragTiltDeg *= decay;
    if (Math.abs(dragTiltDeg) < 0.08) dragTiltDeg = 0;
    return {
      ...motion,
      vx: 0,
      vy: 0,
      dragTiltDeg,
      happyRemainingMs,
      eatRemainingMs: 0,
      blinkRemainingMs: 0,
      expression: "surprised",
    };
  }

  // Eat finishes with a happy celebration burst (1.2s)
  if (state === "eat" && eatRemainingMs <= 0) {
    state = "happy";
    happyRemainingMs = 1200;
    stateElapsedMs = 0;
    stateDurationMs = 1200;
  }

  // Happy burst decays back into the active behavior
  if (state === "happy" && happyRemainingMs <= 0) {
    state = settings.behavior === "auto" ? "idle" : settings.behavior;
    stateElapsedMs = 0;
    stateDurationMs = randomRange(2000, 4800, rng);
  }

  // Forced sit/sleep overrides auto-wandering (never interrupts eat or happy)
  if (state !== "happy" && state !== "eat") {
    if (settings.behavior === "sit" && state !== "sit") {
      state = "sit";
      stateElapsedMs = 0;
      stateDurationMs = 999_999;
    } else if (settings.behavior === "sleep" && state !== "sleep") {
      state = "sleep";
      stateElapsedMs = 0;
      stateDurationMs = 999_999;
    } else if (
      settings.behavior === "auto" &&
      stateElapsedMs >= stateDurationMs
    ) {
      const next = pickNextAutoState(state, rng, hunger);
      state = next.state;
      stateElapsedMs = 0;
      stateDurationMs = next.durationMs;
      if ((state === "walk" || state === "run") && rng() < 0.45) {
        facing = facing === 1 ? -1 : 1;
      }
    }
  }

  // Random natural blinking when eyes are open
  if (state !== "sleep" && state !== "eat" && happyRemainingMs <= 0) {
    blinkTimerMs -= safeDt;
    if (blinkTimerMs <= 0) {
      blinkRemainingMs = 130;
      blinkTimerMs = randomRange(2600, 5800, rng);
    }
  } else {
    blinkRemainingMs = 0;
  }

  // Horizontal movement along bottom of workArea
  const baseSpeed = state === "walk" ? 55 : state === "run" ? 135 : 0;
  vx = baseSpeed * settings.speed * facing;
  x += vx * dtSec;

  if (x <= workArea.x) {
    x = workArea.x;
    if (vx < 0) facing = 1;
  } else if (x >= maxX) {
    x = maxX;
    if (vx > 0) facing = -1;
  }

  // Gentle gravity back to groundY if dropped mid-screen after drag
  if (y < groundY - 0.5) {
    vy = Math.min(vy + 1400 * dtSec, 900);
    y += vy * dtSec;
    if (y >= groundY) {
      y = groundY;
      vy = 0;
    }
  } else {
    y = groundY;
    vy = 0;
  }

  // Residual tilt damping after drag release
  if (Math.abs(dragTiltDeg) > 0.05) {
    dragTiltDeg *= Math.exp(-safeDt / 120);
  } else {
    dragTiltDeg = 0;
  }

  const expression = resolveExpression(
    state,
    happyRemainingMs,
    blinkRemainingMs,
    eatRemainingMs,
  );

  return {
    ...motion,
    x,
    y,
    vx,
    vy,
    facing,
    state,
    expression,
    stateElapsedMs,
    stateDurationMs,
    blinkTimerMs,
    blinkRemainingMs,
    happyRemainingMs,
    eatRemainingMs,
    dragTiltDeg,
  };
}

export function triggerPetAction(
  motion: PetMotion,
  action: PetAction,
  workArea: WorkArea,
  petSize: number,
  dragDeltaX: number = 0,
): PetMotion {
  const now = Date.now();
  const maxX = Math.max(workArea.x, workArea.x + workArea.width - petSize);
  const maxY = getGroundY(workArea, petSize);

  switch (action) {
    case "pet":
      return {
        ...motion,
        state: "happy",
        expression: "happy",
        happyRemainingMs: 1500,
        eatRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 1500,
        vx: 0,
        lastInteractionMs: now,
      };
    case "feed":
      return {
        ...motion,
        state: "eat",
        expression: "eat",
        eatRemainingMs: 2400,
        happyRemainingMs: 0,
        blinkRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 2400,
        vx: 0,
        lastInteractionMs: now,
      };
    case "sit":
      return {
        ...motion,
        state: "sit",
        expression: motion.happyRemainingMs > 0 ? "happy" : "normal",
        eatRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 6500,
        vx: 0,
        lastInteractionMs: now,
      };
    case "sleep":
      return {
        ...motion,
        state: "sleep",
        expression: "sleep",
        happyRemainingMs: 0,
        eatRemainingMs: 0,
        blinkRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 10_000,
        vx: 0,
        lastInteractionMs: now,
      };
    case "run":
      return {
        ...motion,
        state: "run",
        expression: motion.happyRemainingMs > 0 ? "happy" : "normal",
        eatRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 3600,
        lastInteractionMs: now,
      };
    case "auto":
      return {
        ...motion,
        state: "idle",
        expression: motion.happyRemainingMs > 0 ? "happy" : "normal",
        eatRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 2400,
        vx: 0,
        lastInteractionMs: now,
      };
    case "drag-start":
      return {
        ...motion,
        state: "drag",
        expression: "surprised",
        eatRemainingMs: 0,
        vx: 0,
        vy: 0,
        dragTiltDeg: clamp(dragDeltaX * 1.4, -26, 26),
        lastInteractionMs: now,
      };
    case "drag-end":
      return {
        ...motion,
        x: clamp(motion.x, workArea.x, maxX),
        y: clamp(motion.y, workArea.y, maxY),
        state: "idle",
        expression: "normal",
        eatRemainingMs: 0,
        stateElapsedMs: 0,
        stateDurationMs: 2600,
        vx: 0,
        vy: 0,
        lastInteractionMs: now,
      };
  }
}
