/**
 * Portable deterministic math, PRNG, total-order sorting, and canonical hashing.
 *
 * ECMAScript guarantees bit-exact IEEE-754 results for `+`, `-`, `*`, `/`, and `Math.sqrt`,
 * but NOT for `Math.sin`, `Math.cos`, `Math.tan`, `Math.atan2`, `Math.exp`, `Math.pow`,
 * or V8's `**` operator across engines/versions. Every transcendental helper here uses
 * pure arithmetic range reduction and polynomial evaluation so identical seeds and inputs
 * produce identical state hashes in Node, Chromium, Firefox, and Safari.
 */

export const DET_PI = 3.141592653589793;
export const DET_TWO_PI = 6.283185307179586;
export const DET_HALF_PI = 1.5707963267948966;
export const DET_LN2 = 0.6931471805599453;
export const DET_INV_LN2 = 1.4426950408889634;

export const FNV1A_OFFSET_BASIS = 2166136261;
export const FNV1A_PRIME = 16777619;

export interface DetRng {
  state: number;
}

export function normalizeSeed(seed: number): number {
  return (seed | 0) >>> 0;
}

export function createRng(seed: number): DetRng {
  return { state: normalizeSeed(seed) };
}

/**
 * Mulberry32 deterministic PRNG returning an unsigned 32-bit integer.
 */
export function nextRngUint32(rng: DetRng): number {
  const nextState = (rng.state + 0x6d2b79f5) >>> 0;
  rng.state = nextState;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) >>> 0;
}

export function nextRngFloat(rng: DetRng): number {
  return nextRngUint32(rng) / 4294967296;
}

export function nextRngRange(rng: DetRng, min: number, max: number): number {
  return min + (max - min) * nextRngFloat(rng);
}

export function detAbs(x: number): number {
  return x < 0 ? -x : x === 0 ? 0 : x;
}

export function detMin(a: number, b: number): number {
  return a <= b ? a : b;
}

export function detMax(a: number, b: number): number {
  return a >= b ? a : b;
}

export function detClamp(x: number, min: number, max: number): number {
  if (x < min) return min;
  if (x > max) return max;
  return x === 0 ? 0 : x;
}

export function detFloor(x: number): number {
  const trunc = x >= 0 ? x - (x % 1) : x - (x % 1);
  if (x < 0 && x !== trunc) {
    return trunc - 1;
  }
  return trunc === 0 ? 0 : trunc;
}

export function detCeil(x: number): number {
  const f = detFloor(x);
  return x > f ? f + 1 : f;
}

export function detRound(x: number): number {
  return detFloor(x + 0.5);
}

export function detSign(x: number): number {
  if (x > 0) return 1;
  if (x < 0) return -1;
  return 0;
}

export function detLerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function detSqrt(x: number): number {
  if (x <= 0) return 0;
  return Math.sqrt(x);
}

export function detHypot(dx: number, dy: number): number {
  const ax = detAbs(dx);
  const ay = detAbs(dy);
  if (ax === 0 && ay === 0) return 0;
  const maxVal = ax >= ay ? ax : ay;
  const minVal = ax >= ay ? ay : ax;
  const ratio = minVal / maxVal;
  return maxVal * detSqrt(1 + ratio * ratio);
}

/**
 * Reduce angle in radians into [-DET_PI, DET_PI].
 */
export function detNormalizeAngle(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  const wrapped = rad - detFloor((rad + DET_PI) / DET_TWO_PI) * DET_TWO_PI;
  if (wrapped > DET_PI) return wrapped - DET_TWO_PI;
  if (wrapped < -DET_PI) return wrapped + DET_TWO_PI;
  return wrapped === 0 ? 0 : wrapped;
}

/**
 * Deterministic sine via quadrant folding and 13th-degree Maclaurin/Horner polynomial.
 * Max error across [-pi, pi] is < 1e-9 using only IEEE-754 + - * /.
 */
export function detSin(rad: number): number {
  let x = detNormalizeAngle(rad);
  if (x > DET_HALF_PI) {
    x = DET_PI - x;
  } else if (x < -DET_HALF_PI) {
    x = -DET_PI - x;
  }
  const x2 = x * x;
  // sin(x) ~= x * (1 - x^2/6 + x^4/120 - x^6/5040 + x^8/362880 - x^10/39916800 + x^12/6227020800)
  let poly = 1 / 6227020800;
  poly = poly * x2 - 1 / 39916800;
  poly = poly * x2 + 1 / 362880;
  poly = poly * x2 - 1 / 5040;
  poly = poly * x2 + 1 / 120;
  poly = poly * x2 - 1 / 6;
  poly = poly * x2 + 1;
  const result = x * poly;
  return result === 0 ? 0 : result;
}

export function detCos(rad: number): number {
  return detSin(rad + DET_HALF_PI);
}

export function detTan(rad: number): number {
  const c = detCos(rad);
  if (detAbs(c) < 1e-12) {
    return detSin(rad) >= 0 ? 1e12 : -1e12;
  }
  return detSin(rad) / c;
}

/**
 * Deterministic atan(u) for |u| <= 1 using identity folding at tan(pi/12) so
 * the inner argument stays small and the 9th-degree series converges tightly.
 */
function detAtanUnit(u: number): number {
  const TAN_PI_OVER_6 = 0.5773502691896257; // 1 / sqrt(3)
  const TAN_PI_OVER_12 = 0.2679491924311227; // 2 - sqrt(3)
  const PI_OVER_6 = 0.5235987755982989;

  let sign = 1;
  let x = u;
  if (x < 0) {
    sign = -1;
    x = -x;
  }

  let shifted = false;
  if (x > TAN_PI_OVER_12) {
    x = (x - TAN_PI_OVER_6) / (1 + x * TAN_PI_OVER_6);
    shifted = true;
  }

  const x2 = x * x;
  let poly = 1 / 11;
  poly = -1 / 9 + x2 * poly;
  poly = 1 / 7 + x2 * poly;
  poly = -1 / 5 + x2 * poly;
  poly = 1 / 3 + x2 * poly;
  poly = 1 - x2 * poly;
  let angle = x * poly;
  if (shifted) {
    angle += PI_OVER_6;
  }
  return sign * angle;
}

/**
 * Deterministic atan2(y, x) matching full four-quadrant angle semantics.
 */
export function detAtan2(y: number, x: number): number {
  if (x === 0) {
    if (y > 0) return DET_HALF_PI;
    if (y < 0) return -DET_HALF_PI;
    return 0;
  }
  const ay = detAbs(y);
  const ax = detAbs(x);
  let base: number;
  if (ay <= ax) {
    base = detAtanUnit(ay / ax);
  } else {
    base = DET_HALF_PI - detAtanUnit(ax / ay);
  }
  if (x < 0) {
    base = DET_PI - base;
  }
  const result = y < 0 ? -base : base;
  return result === 0 ? 0 : result;
}

/**
 * Deterministic exp(x) via base-2 range reduction and 12th-degree Taylor series.
 */
export function detExp(x: number): number {
  if (!Number.isFinite(x)) {
    return x > 0 ? Infinity : 0;
  }
  if (x > 709) return Infinity;
  if (x < -745) return 0;

  const k = detRound(x * DET_INV_LN2);
  const r = x - k * DET_LN2;

  // Horner form of sum_{n=0}^{12} r^n / n!
  let poly = 1;
  for (let n = 12; n >= 1; n -= 1) {
    poly = 1 + (r * poly) / n;
  }

  let scale = 1;
  let absK = k < 0 ? -k : k;
  let factor = 2;
  while (absK > 0) {
    if ((absK & 1) === 1) {
      scale *= factor;
    }
    absK = absK >>> 1;
    if (absK > 0) {
      factor *= factor;
    }
  }
  return k >= 0 ? poly * scale : poly / scale;
}

/**
 * Deterministic natural log ln(x) via mantissa halving/doubling into [sqrt(0.5), sqrt(2)]
 * and odd atanh series.
 */
export function detLn(x: number): number {
  if (x < 0 || Number.isNaN(x)) return NaN;
  if (x === 0) return -Infinity;
  if (!Number.isFinite(x)) return Infinity;

  const SQRT2 = 1.4142135623730951;
  const INV_SQRT2 = 0.7071067811865476;

  let m = x;
  let k = 0;
  while (m > SQRT2) {
    m *= 0.5;
    k += 1;
  }
  while (m < INV_SQRT2) {
    m *= 2;
    k -= 1;
  }

  const z = (m - 1) / (m + 1);
  const z2 = z * z;
  let sum = 1 / 15;
  sum = 1 / 13 + z2 * sum;
  sum = 1 / 11 + z2 * sum;
  sum = 1 / 9 + z2 * sum;
  sum = 1 / 7 + z2 * sum;
  sum = 1 / 5 + z2 * sum;
  sum = 1 / 3 + z2 * sum;
  sum = 1 + z2 * sum;
  return k * DET_LN2 + 2 * z * sum;
}

/**
 * Deterministic pow(base, exp) avoiding engine-divergent `**` and `Math.pow`.
 */
export function detPow(base: number, exp: number): number {
  if (exp === 0) return 1;
  if (base === 1) return 1;
  if (base === 0) return exp > 0 ? 0 : Infinity;

  const isIntExp = Number.isInteger(exp) && detAbs(exp) <= 1024;
  if (isIntExp) {
    let absExp = exp < 0 ? -exp : exp;
    let acc = 1;
    let cur = base;
    while (absExp > 0) {
      if ((absExp & 1) === 1) {
        acc *= cur;
      }
      absExp = absExp >>> 1;
      if (absExp > 0) {
        cur *= cur;
      }
    }
    return exp >= 0 ? acc : 1 / acc;
  }

  if (base < 0) return NaN;
  return detExp(exp * detLn(base));
}

export function detQuantize(value: number, scale = 1000): number {
  if (!Number.isFinite(value)) return 0;
  const q = detRound(value * scale) / scale;
  return q === 0 ? 0 : q;
}

/**
 * Pure total-order merge sort returning a fresh array so ordering never depends
 * on comparator ties or mutates input collections in place.
 */
export function detSortBy<T>(
  items: readonly T[],
  compare: (a: T, b: T) => number,
  tieBreakId: (item: T) => number | string,
): T[] {
  const result = items.slice();
  if (result.length <= 1) return result;

  const totalCompare = (a: T, b: T): number => {
    const primary = compare(a, b);
    if (primary !== 0) return primary;
    const idA = tieBreakId(a);
    const idB = tieBreakId(b);
    if (idA === idB) return 0;
    return idA < idB ? -1 : 1;
  };

  // Bottom-up iterative merge sort (stable, deterministic, avoids Array.prototype.sort lint ban).
  const work = new Array<T>(result.length);
  for (let width = 1; width < result.length; width *= 2) {
    for (let left = 0; left < result.length; left += width * 2) {
      const mid = detMin(left + width, result.length);
      const right = detMin(left + width * 2, result.length);
      let i = left;
      let j = mid;
      let k = left;
      while (i < mid && j < right) {
        const a = result[i]!;
        const b = result[j]!;
        if (totalCompare(a, b) <= 0) {
          work[k] = a;
          i += 1;
        } else {
          work[k] = b;
          j += 1;
        }
        k += 1;
      }
      while (i < mid) {
        work[k] = result[i]!;
        i += 1;
        k += 1;
      }
      while (j < right) {
        work[k] = result[j]!;
        j += 1;
        k += 1;
      }
    }
    for (let idx = 0; idx < result.length; idx += 1) {
      result[idx] = work[idx]!;
    }
  }
  return result;
}

const floatScratch = new ArrayBuffer(8);
const floatView = new DataView(floatScratch);

export function hashByte(hash: number, byte: number): number {
  const mixed = (hash ^ (byte & 0xff)) >>> 0;
  return Math.imul(mixed, FNV1A_PRIME) >>> 0;
}

export function hashInt32(hash: number, value: number): number {
  const v = value | 0;
  let h = hashByte(hash, v & 0xff);
  h = hashByte(h, (v >>> 8) & 0xff);
  h = hashByte(h, (v >>> 16) & 0xff);
  h = hashByte(h, (v >>> 24) & 0xff);
  return h;
}

export function hashBool(hash: number, value: boolean): number {
  return hashByte(hash, value ? 1 : 0);
}

/**
 * Hash IEEE-754 float64 bits canonically (normalizing -0 to +0 and NaN payloads).
 */
export function hashFloat64(hash: number, value: number): number {
  if (Number.isNaN(value)) {
    return hashInt32(hashInt32(hash, 0x7ff80000), 0);
  }
  const canonical = value === 0 ? 0 : value;
  floatView.setFloat64(0, canonical, false);
  let h = hash;
  for (let i = 0; i < 8; i += 1) {
    h = hashByte(h, floatView.getUint8(i));
  }
  return h;
}

export function hashString(hash: number, value: string): number {
  let h = hashInt32(hash, value.length);
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    h = hashByte(h, code & 0xff);
    h = hashByte(h, (code >>> 8) & 0xff);
  }
  return h;
}

export function hashToHex(hash: number): string {
  return (hash >>> 0).toString(16).padStart(8, '0');
}
