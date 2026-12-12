// Matrices and systems of linear equations. Every expected number below is
// worked out by hand (cofactor expansion for determinants and inverses,
// substitution for the systems); the working is in each test's name or comment.
import { describe, it, expect } from 'vitest';
import { evaluateNotebook } from '../src/engine';
import { last, run, valueIn, partsIn } from './helpers';

/** The entries of a matrix result as plain numbers in `unit` (SI if none). */
function entries(v: unknown, unit?: string): number[][] {
  return (v as unknown[][]).map((r) => r.map((x) => valueIn(x as never, unit)));
}

describe('writing and showing matrices', () => {
  it('[1, 2; 3, 4] and [[1, 2], [3, 4]] are the same 2×2 matrix', () => {
    expect(last(['[1, 2; 3, 4]']).display).toBe('[1, 2; 3, 4]');
    expect(last(['[[1, 2], [3, 4]]']).display).toBe('[1, 2; 3, 4]');
  });

  it('typesets as a bracketed matrix', () => {
    expect(last(['A = [1, 2; 3, 4]']).tex).toBe('A = \\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}');
  });

  it('shows one shared unit when every entry has it: [3, -1; -1, 2] mS', () => {
    expect(last(['G = [3 mS, -1 mS; -1 mS, 2 mS]']).display).toBe('[3, -1; -1, 2] mS');
  });

  it('rows of different lengths are refused', () => {
    expect(last(['[[1, 2], [3]]']).error).toMatch(/same number of values/);
  });

  it('A[i, j] is one entry and A[i] a row (counting from 1)', () => {
    const r = run(['A = [2, 1; 1, 3]', 'A[2, 1]', 'A[1]', 'A[3, 1]']);
    expect(r[1].display).toBe('1');
    expect(r[2].display).toBe('[2, 1]');
    expect(r[3].error).toMatch(/row from 1 to 2/);
  });
});

describe('matrix arithmetic', () => {
  it('[1, 2; 3, 4] · [5, 6; 7, 8] = [19, 22; 43, 50] (1·5+2·7 = 19, 1·6+2·8 = 22, 3·5+4·7 = 43, 3·6+4·8 = 50)', () => {
    expect(last(['[1, 2; 3, 4] * [5, 6; 7, 8]']).display).toBe('[19, 22; 43, 50]');
  });

  it('matrix times vector: [2, 1; 1, 3] · [1, 2] = [4, 7]', () => {
    expect(last(['[2, 1; 1, 3] * [1, 2]']).display).toBe('[4, 7]');
  });

  it('vector times matrix (a row on the left): [1, 2] · [2, 1; 1, 3] = [4, 7]', () => {
    expect(last(['[1, 2] * [2, 1; 1, 3]']).display).toBe('[4, 7]');
  });

  it('adding, subtracting and scaling go entry by entry', () => {
    const r = run(['A = [2, 1; 1, 3]', 'A + [1, 1; 1, 1]', 'A - A', '2 * A', 'A / 2', 'A + 1']);
    expect(r[1].display).toBe('[3, 2; 2, 4]');
    expect(r[2].display).toBe('[0, 0; 0, 0]');
    expect(r[3].display).toBe('[4, 2; 2, 6]');
    expect(r[4].display).toBe('[1, 0.5; 0.5, 1.5]');
    expect(r[5].display).toBe('[3, 2; 2, 4]');
  });

  it('A² = A·A: [2, 1; 1, 3]² = [5, 5; 5, 10]', () => {
    expect(last(['[2, 1; 1, 3]^2']).display).toBe('[5, 5; 5, 10]');
  });

  it('sizes that do not fit are refused with both sizes named', () => {
    expect(last(['[1, 2; 3, 4] * [1, 2, 3]']).error).toMatch(/multiply a 2×2 matrix and a vector of 3 values/);
    expect(last(['[1, 2; 3, 4] + [1, 2, 3; 4, 5, 6]']).error).toMatch(/add a 2×2 matrix and a 2×3 matrix/);
  });

  it('dividing by a matrix is refused, pointing to inv() and linsolve()', () => {
    expect(last(['1 / [1, 2; 3, 4]']).error).toMatch(/inv\(A\)/);
  });

  it('units multiply through: G · V with G in mS and V in V gives mA', () => {
    const r = last(['[3 mS, -1 mS; -1 mS, 2 mS] * [4 V, 2 V]']);
    expect(r.display).toBe('[10, 0] mA'); // 3·4 − 1·2 = 10, −1·4 + 2·2 = 0
  });
});

describe('transpose, determinant, inverse', () => {
  it('transpose([1, 2; 3, 4]) = [1, 3; 2, 4]', () => {
    expect(last(['transpose([1, 2; 3, 4])']).display).toBe('[1, 3; 2, 4]');
  });

  it('transpose of a 2×3 matrix is 3×2', () => {
    expect(last(['transpose([1, 2, 3; 4, 5, 6])']).display).toBe('[1, 4; 2, 5; 3, 6]');
  });

  it('det([1, 2; 3, 4]) = 1·4 − 2·3 = −2', () => {
    expect(valueIn(last(['det([1, 2; 3, 4])']).value)).toBeCloseTo(-2, 12);
  });

  it('det([2, 0, 1; 1, 3, 2; 1, 1, 2]) = 2·(3·2 − 2·1) − 0 + 1·(1·1 − 3·1) = 8 − 2 = 6', () => {
    expect(valueIn(last(['det([2, 0, 1; 1, 3, 2; 1, 1, 2])']).value)).toBeCloseTo(6, 12);
  });

  it('a singular matrix has determinant 0: det([1, 2; 2, 4]) = 4 − 4', () => {
    expect(valueIn(last(['det([1, 2; 2, 4])']).value)).toBe(0);
  });

  it('det of a conductance matrix has the unit S²: det([3, -1; -1, 2] mS) = 6 − 1 = 5 mS²', () => {
    expect(last(['det([3 mS, -1 mS; -1 mS, 2 mS])']).display).toBe('5 mS²');
  });

  it('inv([2, 1; 1, 3]) = [3, −1; −1, 2] / 5 = [0.6, −0.2; −0.2, 0.4]', () => {
    expect(last(['inv([2, 1; 1, 3])']).display).toBe('[0.6, -0.2; -0.2, 0.4]');
  });

  it('inverse of a 3×3: adjugate [4, 1, −3; 0, 3, −3; −2, −2, 6] over det 6', () => {
    const m = entries(last(['inv([2, 0, 1; 1, 3, 2; 1, 1, 2])']).value);
    const want = [
      [4 / 6, 1 / 6, -3 / 6],
      [0, 3 / 6, -3 / 6],
      [-2 / 6, -2 / 6, 1],
    ];
    m.forEach((r, i) => r.forEach((x, j) => expect(x).toBeCloseTo(want[i][j], 12)));
  });

  it('inv(A) · A is the identity, and A^-1 is inv(A)', () => {
    const r = run(['A = [2, 0, 1; 1, 3, 2; 1, 1, 2]', 'inv(A) * A', 'A^-1 - inv(A)']);
    expect(r[1].display).toBe('[1, 0, 0; 0, 1, 0; 0, 0, 1]');
    expect(entries(r[2].value).flat().every((x) => Math.abs(x) < 1e-12)).toBe(true);
  });

  it('the inverse of a conductance matrix is a resistance matrix: inv([3, -1; -1, 2] mS) = [2, 1; 1, 3]/5 kΩ = [400, 200; 200, 600] Ω', () => {
    expect(last(['inv([3 mS, -1 mS; -1 mS, 2 mS])']).display).toBe('[400, 200; 200, 600] Ω');
  });

  it('a square of a named unit is written as such: 3 V · 2 V = 6 V², 2 mA · 3 mA = 6×10⁻⁶ A² = 6 mA² (not in SI base units)', () => {
    expect(last(['3 V * 2 V']).display).toBe('6 V²');
    expect(last(['2 mA * 3 mA']).display).toBe('6 mA²');
  });

  it('a singular matrix has no inverse', () => {
    expect(last(['inv([1, 2; 2, 4])']).error).toMatch(/singular/);
  });

  it('det() and inv() need a square matrix', () => {
    expect(last(['det([1, 2, 3; 4, 5, 6])']).error).toMatch(/square matrix.*2×3/);
    expect(last(['inv([1, 2, 3])']).error).toMatch(/needs a matrix/);
  });

  it('units that cannot come from a system of equations are refused', () => {
    expect(last(['inv([1 V, 2 A; 3, 4])']).error).toMatch(/units in this matrix don't fit/);
  });

  it('complex matrix: det([1+j, -j; -j, 2]) = (1+j)·2 − (−j)(−j) = 2 + 2j + 1 = 3 + 2j', () => {
    const z = partsIn(last(['det([1 + j, -j; -j, 2])']).value);
    expect(z.re).toBeCloseTo(3, 12);
    expect(z.im).toBeCloseTo(2, 12);
  });

  it('identity(3) and trace([2, 1; 1, 3]) = 5', () => {
    expect(last(['identity(3)']).display).toBe('[1, 0, 0; 0, 1, 0; 0, 0, 1]');
    expect(last(['trace([2, 1; 1, 3])']).display).toBe('5');
  });

  it('typesets transpose, inverse and determinant in the usual notation', () => {
    const r = run(['A = [2, 1; 1, 3]', 'transpose(A)', 'inv(A)', 'det(A)']);
    expect(r[1].tex).toMatch(/^A\^\{\\mathsf\{T\}\} = /);
    expect(r[2].tex).toMatch(/^A\^\{-1\} = /);
    expect(r[3].tex).toBe('\\det A = 5');
  });
});

describe('linsolve(A, b): systems in matrix form', () => {
  it('nodal analysis: [3, −1; −1, 2] mS · V = [10, 0] mA gives V = [4, 2] V (V₂ = V₁/2, 3V₁ − V₁/2 = 10 → V₁ = 4)', () => {
    const r = run(['G = [3 mS, -1 mS; -1 mS, 2 mS]', 'I = [10 mA, 0 mA]', 'V = linsolve(G, I)', 'G * V']);
    expect(r[2].display).toBe('[4, 2] V');
    expect(r[3].display).toBe('[10, 0] mA'); // check: G·V gives I back
  });

  it('3 × 3 with plain numbers: x + y + z = 6, 2y + 5z = −4, 2x + 5y − z = 27 → (5, 3, −2)', () => {
    const v = last(['linsolve([1, 1, 1; 0, 2, 5; 2, 5, -1], [6, -4, 27])']).value as number[];
    [5, 3, -2].forEach((want, i) => expect(v[i]).toBeCloseTo(want, 12));
  });

  it('b must have one value per row', () => {
    expect(last(['linsolve([1, 2; 3, 4], [1, 2, 3])']).error).toMatch(/as many values as A has rows \(2\)/);
  });

  it('b with the wrong unit is refused', () => {
    expect(last(['linsolve([3 mS, -1 mS; -1 mS, 2 mS], [10 mA, 1 V])']).error).toMatch(/units of b/);
  });
});

describe('solve ... for x, y: systems by name', () => {
  it('x + y = 3, x − y = 1 → x = 2, y = 1 (add: 2x = 4)', () => {
    const r = last(['solve x + y = 3, x - y = 1 for x, y']);
    expect(r.display).toBe('x = 2, y = 1');
    expect(r.tex).toBe(
      '\\left\\{\\begin{aligned} x + y &= 3 \\\\ x - y &= 1 \\end{aligned}\\right.\\quad\\Rightarrow\\quad x = 2,\\quad y = 1',
    );
  });

  it('defines every unknown for the lines below', () => {
    expect(last(['solve x + y = 3, x - y = 1 for x, y', 'x * y']).display).toBe('2');
  });

  it('mesh currents, units worked out from the equations: 4k·I₁ − 3k·I₂ = 10, −3k·I₁ + 5k·I₂ = 0 → I₂ = 30/11 mA, I₁ = 50/11 mA', () => {
    const r = run([
      'V_1 = 10 V',
      'R_1 = 1 kΩ',
      'R_2 = 2 kΩ',
      'R_3 = 3 kΩ',
      'solve I_1*R_1 + (I_1 - I_2)*R_3 = V_1, (I_2 - I_1)*R_3 + I_2*R_2 = 0 for I_1, I_2',
      'I_1',
      'I_2',
    ]);
    expect(r[4].display).toBe('I_1 = 4.545 mA, I_2 = 2.727 mA');
    expect(valueIn(r[5].value, 'mA')).toBeCloseTo(50 / 11, 10);
    expect(valueIn(r[6].value, 'mA')).toBeCloseTo(30 / 11, 10);
  });

  it('AC mesh with a capacitor (Z₃ = −1000j Ω): I₂ = 10/(1000·(2 + j)) = (4 − 2j) mA, I₁ = (1 + j)·I₂ = (6 + 2j) mA', () => {
    const r = run([
      'Z_1 = 1 kΩ',
      'Z_2 = 1 kΩ',
      'Z_3 = -1000j Ω',
      'solve I_1*(Z_1 + Z_3) - I_2*Z_3 = 10 V, -I_1*Z_3 + I_2*(Z_2 + Z_3) = 0 for I_1, I_2',
      'I_1',
      'I_2',
    ]);
    const i1 = partsIn(r[4].value, 'mA');
    const i2 = partsIn(r[5].value, 'mA');
    expect(i1.re).toBeCloseTo(6, 10);
    expect(i1.im).toBeCloseTo(2, 10);
    expect(i2.re).toBeCloseTo(4, 10);
    expect(i2.im).toBeCloseTo(-2, 10);
  });

  it('complex coefficients: x + j·y = 1, x − j·y = 3 → x = 2, j·y = −1 so y = j', () => {
    expect(last(['solve x + j*y = 1, x - j*y = 3 for x, y']).display).toBe('x = 2, y = 1j');
  });

  it('starting values after near set the units: a + b = 3 V, a − b = 1 V → a = 2 V, b = 1 V', () => {
    expect(last(['solve a + b = 3 V, a - b = 1 V for a, b near 1 V, 1 V']).display).toBe('a = 2 V, b = 1 V');
  });

  it('three unknowns: x + y + z = 6, 2y + 5z = −4, 2x + 5y − z = 27 → x = 5, y = 3, z = −2', () => {
    expect(last(['solve x + y + z = 6, 2*y + 5*z = -4, 2*x + 5*y - z = 27 for x, y, z']).display).toBe('x = 5, y = 3, z = -2');
  });

  it('carries uncertainty: x·R + y·R = 2 V, x = y, with R = 1 kΩ ± 1 % → x = y = 1 mA ± 1 %', () => {
    const r = last(['R = 1 kΩ ± 1 %', 'solve x*R + y*R = 2 V, x - y = 0 mA for x, y']);
    expect(r.display).toBe('x = (1.000 ± 0.010) mA, y = (1.000 ± 0.010) mA');
  });

  it('equations that are not linear are refused', () => {
    expect(last(['solve x*y = 2, x + y = 3 for x, y']).error).toMatch(/not linear in x, y/);
  });

  it('dependent or contradicting equations have no single solution', () => {
    expect(last(['solve x + y = 1, x + y = 2 for x, y']).error).toMatch(/no single solution/);
  });

  it('needs as many equations as unknowns', () => {
    expect(last(['solve x = 1 for x, y']).error).toMatch(/1 equation and 2 unknowns/);
  });

  it('the units of each side are checked', () => {
    expect(last(['solve a + b = 3 V, a - b = 1 for a, b near 1 V, 1 V']).error).toMatch(/In equation 2/);
  });

  it('a later line using an unknown of a failed system is told which line failed', () => {
    expect(last(['solve x*y = 2, x + y = 3 for x, y', 'y + 1']).error).toMatch(/line 1/);
  });
});

describe('Romanian messages for matrices and systems', () => {
  const ro = (lines: string[]) => evaluateNotebook(lines, undefined, [], 'ro').at(-1)!;

  it('singular matrix', () => {
    expect(ro(['inv([1, 2; 2, 4])']).error).toBe(
      'inv(): matricea este singulară (rândurile ei depind unele de altele), deci nu există un singur răspuns.',
    );
  });

  it('sizes that do not fit', () => {
    expect(ro(['[1, 2; 3, 4] * [1, 2, 3]']).error).toBe(
      'Nu pot înmulți o matrice 2×2 și un vector cu 3 valori: dimensiunile lor nu se potrivesc.',
    );
  });

  it('not a linear system', () => {
    expect(ro(['solve x*y = 2, x + y = 3 for x, y']).error).toMatch(/nu sunt liniare în x, y/);
  });
});
