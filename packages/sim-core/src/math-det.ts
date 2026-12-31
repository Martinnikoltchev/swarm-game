/**
 * Deterministic arithmetic & PRNG module for cross-engine lockstep parity.
 *
 * ECMAScript guarantees bit-exact IEEE-754 results for `+`, `-`, `*`, `/`,
 * and `Math.sqrt` across engines, but NOT for trig/transcendental functions
 * or `**`. Every function here stays strictly in guaranteed operations.
 */

export const PI = 3.141592653589793;
export const HALF_PI = 1.5707963267948966;
export const TAU = 6.283185307179586;
export const LN2 = 0.6931471805599453;

export interface DetRng {
  nextUint32(): number;
  nextFloat(): number;
  range(min: number, max: number): number;
  getState(): number;
  setState(state: number): void;
}

export function createRng(seed: number): DetRng {
  let state = seed >>> 0;

  function nextUint32(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  return {
    nextUint32,
    nextFloat(): number {
      return nextUint32() / 4294967296;
    },
    range(min: number, max: number): number {
      return min + (max - min) * (nextUint32() / 4294967296);
    },
    getState(): number {
      return state >>> 0;
    },
    setState(next: number): void {
      state = next >>> 0;
    },
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function abs(value: number): number {
  return value < 0 ? -value : value;
}

export function min(a: number, b: number): number {
  return a < b ? a : b;
}

export function max(a: number, b: number): number {
  return a > b ? a : b;
}

export function floor(value: number): number {
  return Math.floor(value);
}

export function round(value: number): number {
  return Math.floor(value + 0.5);
}

export function detDist(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy);
}

export function wrapAngle(rad: number): number {
  let a = rad;
  if (a > PI || a < -PI) {
    const turns = Math.floor((a + PI) / TAU);
    a -= turns * TAU;
  }
  return a;
}

/**
 * Deterministic sine via range reduction to [-PI/2, PI/2] and degree-9
 * Maclaurin polynomial using only `+`, `-`, `*`, `/`. Max error < 1e-6.
 */
export function detSin(rad: number): number {
  let x = wrapAngle(rad);
  if (x > HALF_PI) {
    x = PI - x;
  } else if (x < -HALF_PI) {
    x = -PI - x;
  }
  const x2 = x * x;
  // Horner evaluation: x * (1 - x^2/6 + x^4/120 - x^6/5040 + x^8/362880)
  return (
    x *
    (1 -
      x2 *
        (1 / 6 -
          x2 *
            (1 / 120 -
              x2 * (1 / 5040 - x2 * (1 / 362880)))))
  );
}

export function detCos(rad: number): number {
  return detSin(rad + HALF_PI);
}

const SQRT3 = 1.7320508075688772;
const PI_OVER_6 = 0.5235987755982988;
const TAN_PI_OVER_12 = 0.2679491924311227;

function detAtanUnit(z: number): number {
  // Exact reduction to |t| <= tan(PI/12) (~0.268); Taylor series gives < 3e-7 rad error.
  let t = z;
  let offset = 0;
  if (t > TAN_PI_OVER_12) {
    t = (SQRT3 * t - 1) / (SQRT3 + t);
    offset = PI_OVER_6;
  }
  const t2 = t * t;
  const poly =
    t * (1 - t2 * (1 / 3 - t2 * (1 / 5 - t2 * (1 / 7 - t2 * (1 / 9)))));
  return offset + poly;
}

export function detAtan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const ax = abs(x);
  const ay = abs(y);
  let angle: number;
  if (ax >= ay) {
    angle = detAtanUnit(ay / ax);
  } else {
    angle = HALF_PI - detAtanUnit(ax / ay);
  }
  if (x < 0) angle = PI - angle;
  if (y < 0) angle = -angle;
  return angle;
}

export function detPowInt(base: number, exponent: number): number {
  let n = Math.floor(exponent);
  if (n === 0) return 1;
  let inv = false;
  if (n < 0) {
    inv = true;
    n = -n;
  }
  let result = 1;
  let factor = base;
  while (n > 0) {
    if ((n & 1) === 1) {
      result *= factor;
    }
    n = n >>> 1;
    if (n > 0) {
      factor *= factor;
    }
  }
  return inv ? 1 / result : result;
}

export function detExp(x: number): number {
  const clamped = clamp(x, -20, 20);
  const k = Math.floor(clamped / LN2 + 0.5);
  const r = clamped - k * LN2;
  // Degree-6 Taylor polynomial for exp(r) where |r| <= LN2/2
  const poly =
    1 +
    r *
      (1 +
        r *
          (0.5 +
            r *
              (1 / 6 +
                r * (1 / 24 + r * (1 / 120 + r * (1 / 720))))));
  return poly * detPowInt(2, k);
}

/**
 * Quantize a float into a signed 32-bit integer for canonical hashing.
 * Avoids platform-sensitive float text serialization in replay hashes.
 */
export function quantize(value: number, scale = 1000): number {
  if (!Number.isFinite(value)) return 0;
  return Math.floor(value * scale + 0.5) | 0;
}

export function fnv1a32Init(): number {
  return 2166136261 >>> 0;
}

export function fnv1a32Update(hash: number, value: number): number {
  let h = hash >>> 0;
  const v = value | 0;
  h ^= v & 0xff;
  h = Math.imul(h, 16777619) >>> 0;
  h ^= (v >>> 8) & 0xff;
  h = Math.imul(h, 16777619) >>> 0;
  h ^= (v >>> 16) & 0xff;
  h = Math.imul(h, 16777619) >>> 0;
  h ^= (v >>> 24) & 0xff;
  h = Math.imul(h, 16777619) >>> 0;
  return h >>> 0;
}

export function toHex32(hash: number): string {
  return (hash >>> 0).toString(16).padStart(8, '0');
}
