import type { Matrix, Vector } from "./linalg";

// Matrix core — numerical foundation beyond linalg.ts (multiply/solve/inverse/det). Adds
// trace, norms, dot/cross, diag, element-wise ops, and symmetric eigenvalues (Jacobi).

export function trace(A: Matrix): number {
  let s = 0;
  for (let i = 0; i < Math.min(A.length, A[0]?.length ?? 0); i++) s += A[i][i];
  return s;
}

/** Frobenius norm of a matrix, or L2 norm of a vector. */
export function norm(A: Matrix | Vector): number {
  let s = 0;
  if (Array.isArray(A[0])) {
    for (const row of A as Matrix) for (const v of row) s += v * v;
  } else {
    for (const v of A as Vector) s += v * v;
  }
  return Math.sqrt(s);
}

export function dot(a: Vector, b: Vector): number {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) s += a[i] * b[i];
  return s;
}

export function cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** diag(vector) → diagonal matrix; diag(matrix) → its diagonal as a vector. */
export function diag(x: Matrix | Vector): Matrix | Vector {
  if (Array.isArray(x[0])) {
    const A = x as Matrix;
    return A.map((r, i) => r[i]);
  }
  const v = x as Vector;
  return v.map((val, i) => v.map((_, j) => (i === j ? val : 0)));
}

export function add(A: Matrix, B: Matrix): Matrix {
  return A.map((r, i) => r.map((v, j) => v + B[i][j]));
}
export function sub(A: Matrix, B: Matrix): Matrix {
  return A.map((r, i) => r.map((v, j) => v - B[i][j]));
}
export function scale(A: Matrix, k: number): Matrix {
  return A.map((r) => r.map((v) => v * k));
}

/**
 * Eigenvalues of a SYMMETRIC matrix via the cyclic Jacobi algorithm. Returns eigenvalues
 * sorted descending. (For general matrices, use the characteristic polynomial / QR elsewhere.)
 */
export function eigSym(input: Matrix): number[] {
  const n = input.length;
  const A = input.map((r) => r.slice());
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
    if (off < 1e-20) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-18) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p], akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k], aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
      }
    }
  }
  const vals: number[] = [];
  for (let i = 0; i < n; i++) vals.push(A[i][i]);
  return vals.sort((a, b) => b - a);
}
