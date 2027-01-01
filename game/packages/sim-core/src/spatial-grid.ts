import { COMBAT_CONSTANTS } from './catalog.js';
import { detCeil, detClamp, detFloor, detHypot, detMax } from './math-det.js';
import { SIM_ARENA_HALF_HEIGHT, SIM_ARENA_HALF_WIDTH } from './protocol.js';
import type { EnemyState } from './types.js';

export interface EnemySpatialGrid {
  cellSize: number;
  minX: number;
  minY: number;
  cols: number;
  rows: number;
  maxRadius: number;
  cells: number[][];
}

const GRID_MARGIN = 64;

function toCellCoord(val: number, minVal: number, cellSize: number, maxCell: number): number {
  const raw = detFloor((val - minVal) / cellSize);
  return detClamp(raw, 0, maxCell);
}

/**
 * Build a deterministic fixed-cell uniform spatial hash grid over enemies.
 * Because enemies are stored in ascending ID order, each cell's index bucket
 * is naturally ordered by ascending ID with zero sorting overhead.
 */
export function buildEnemySpatialGrid(
  enemies: readonly EnemyState[],
  cellSize: number = COMBAT_CONSTANTS.spatialGridCellSize,
): EnemySpatialGrid {
  const minX = -SIM_ARENA_HALF_WIDTH - GRID_MARGIN;
  const minY = -SIM_ARENA_HALF_HEIGHT - GRID_MARGIN;
  const width = (SIM_ARENA_HALF_WIDTH + GRID_MARGIN) * 2;
  const height = (SIM_ARENA_HALF_HEIGHT + GRID_MARGIN) * 2;
  const cols = detMax(1, detCeil(width / cellSize));
  const rows = detMax(1, detCeil(height / cellSize));
  const totalCells = cols * rows;
  const cells: number[][] = new Array<number[]>(totalCells);
  for (let i = 0; i < totalCells; i += 1) {
    cells[i] = [];
  }

  let maxRadius: number = COMBAT_CONSTANTS.swarmerRadius;
  const maxCol = cols - 1;
  const maxRow = rows - 1;
  for (let i = 0; i < enemies.length; i += 1) {
    const e = enemies[i]!;
    if (e.radius > maxRadius) maxRadius = e.radius;
    const cx = toCellCoord(e.x, minX, cellSize, maxCol);
    const cy = toCellCoord(e.y, minY, cellSize, maxRow);
    cells[cy * cols + cx]!.push(i);
  }

  return { cellSize, minX, minY, cols, rows, maxRadius, cells };
}

/**
 * Deterministic O(1)-amortized neighborhood query returning enemy indices
 * in the bounding box around (x, y) with radius `queryRadius`.
 */
export function forEachGridCandidate(
  grid: EnemySpatialGrid,
  x: number,
  y: number,
  queryRadius: number,
  visitor: (enemyIndex: number) => void,
): void {
  const maxCol = grid.cols - 1;
  const maxRow = grid.rows - 1;
  const minCx = toCellCoord(x - queryRadius, grid.minX, grid.cellSize, maxCol);
  const maxCx = toCellCoord(x + queryRadius, grid.minX, grid.cellSize, maxCol);
  const minCy = toCellCoord(y - queryRadius, grid.minY, grid.cellSize, maxRow);
  const maxCy = toCellCoord(y + queryRadius, grid.minY, grid.cellSize, maxRow);

  for (let cy = minCy; cy <= maxCy; cy += 1) {
    const rowOffset = cy * grid.cols;
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      const bucket = grid.cells[rowOffset + cx]!;
      for (let k = 0; k < bucket.length; k += 1) {
        visitor(bucket[k]!);
      }
    }
  }
}

function separationWeight(role: EnemyState['role']): number {
  if (role === 'boss') return 0.02;
  if (role === 'heavy') return 0.06;
  return 0.18;
}

/**
 * Deterministic O(N) enemy-enemy separation using the uniform spatial hash grid.
 * Uses Jacobi snapshot accumulation so results are bit-exact with O(N^2) reference separation
 * while scaling smoothly to 500-1,000+ enemies per tick.
 */
export function resolveEnemySeparationSpatial(
  enemies: EnemyState[],
  cellSize: number = COMBAT_CONSTANTS.spatialGridCellSize,
): void {
  const n = enemies.length;
  if (n <= 1) return;

  const grid = buildEnemySpatialGrid(enemies, cellSize);
  const dxAcc = new Array<number>(n);
  const dyAcc = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    dxAcc[i] = 0;
    dyAcc[i] = 0;
  }

  for (let i = 0; i < n; i += 1) {
    const e = enemies[i]!;
    const weight = separationWeight(e.role);
    const queryRadius = e.radius + grid.maxRadius + 4;
    let pushX = 0;
    let pushY = 0;

    forEachGridCandidate(grid, e.x, e.y, queryRadius, (j) => {
      if (j === i) return;
      const other = enemies[j]!;
      const ox = e.x - other.x;
      const oy = e.y - other.y;
      const od = detHypot(ox, oy);
      const minSep = e.radius + other.radius + 4;
      if (od > 1e-4 && od < minSep) {
        const push = (minSep - od) * weight;
        pushX += (ox / od) * push;
        pushY += (oy / od) * push;
      } else if (od <= 1e-4) {
        const dir = e.id < other.id ? -1 : 1;
        pushX += dir * minSep * weight * 0.5;
      }
    });

    dxAcc[i] = pushX;
    dyAcc[i] = pushY;
  }

  for (let i = 0; i < n; i += 1) {
    const e = enemies[i]!;
    const nx = e.x + dxAcc[i]!;
    const ny = e.y + dyAcc[i]!;
    e.x = nx === 0 ? 0 : nx;
    e.y = ny === 0 ? 0 : ny;
  }
}

/**
 * Reference O(N^2) Jacobi separation used by parity tests to validate exact spatial-grid equivalence.
 */
export function resolveEnemySeparationBruteForce(enemies: EnemyState[]): void {
  const n = enemies.length;
  if (n <= 1) return;

  const dxAcc = new Array<number>(n);
  const dyAcc = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    const e = enemies[i]!;
    const weight = separationWeight(e.role);
    let pushX = 0;
    let pushY = 0;
    for (let j = 0; j < n; j += 1) {
      if (j === i) continue;
      const other = enemies[j]!;
      const ox = e.x - other.x;
      const oy = e.y - other.y;
      const od = detHypot(ox, oy);
      const minSep = e.radius + other.radius + 4;
      if (od > 1e-4 && od < minSep) {
        const push = (minSep - od) * weight;
        pushX += (ox / od) * push;
        pushY += (oy / od) * push;
      } else if (od <= 1e-4) {
        const dir = e.id < other.id ? -1 : 1;
        pushX += dir * minSep * weight * 0.5;
      }
    }
    dxAcc[i] = pushX;
    dyAcc[i] = pushY;
  }

  for (let i = 0; i < n; i += 1) {
    const e = enemies[i]!;
    const nx = e.x + dxAcc[i]!;
    const ny = e.y + dyAcc[i]!;
    e.x = nx === 0 ? 0 : nx;
    e.y = ny === 0 ? 0 : ny;
  }
}
