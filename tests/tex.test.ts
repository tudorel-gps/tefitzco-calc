// Rendering: the LaTeX we produce for key expressions, and that KaTeX accepts it.
import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { last, run } from './helpers';
import { nameTex, parseExpression, exprTex } from '../src/engine';

const tex = (expr: string) => exprTex(parseExpression(expr));

function rendersCleanly(t: string): void {
  expect(() => katex.renderToString(t, { throwOnError: true, strict: 'error' })).not.toThrow();
}

describe('names', () => {
  const cases: [string, string][] = [
    ['R_1', 'R_{1}'],
    ['R1', 'R_{1}'],
    ['V_in', 'V_{\\mathrm{in}}'],
    ['V_C', 'V_{C}'],
    ['tau', '\\tau'],
    ['rho', '\\rho'],
    ['τ', '\\tau'],
    ['ω_0', '\\omega_{0}'],
    ['ε0', '\\varepsilon_{0}'],
    ['Delta_T', '\\Delta_{T}'],
    ['kB', 'k_{\\mathrm{B}}'],
    ['x', 'x'],
    ['Ek', '\\mathit{Ek}'],
  ];
  for (const [name, expected] of cases) {
    it(`${name} -> ${expected}`, () => {
      expect(nameTex(name)).toBe(expected);
      rendersCleanly(expected);
    });
  }
});

describe('expressions', () => {
  const cases: [string, string][] = [
    ['rho * L / A', '\\frac{\\rho\\,L}{A}'],
    ['(a + b) / (c + d)', '\\frac{a + b}{c + d}'],
    ['x^2', 'x^{2}'],
    ['(a + b)^2', '\\left(a + b\\right)^{2}'],
    ['x^(n + 1)', 'x^{n + 1}'],
    ['sqrt(x)', '\\sqrt{x}'],
    ['abs(x)', '\\left|x\\right|'],
    ['sin(theta)', '\\sin\\left(\\theta\\right)'],
    ['exp(-t / tau)', 'e^{-t/\\tau}'],
    ['ln(x)', '\\ln\\left(x\\right)'],
    ['log(x)', '\\log_{10}\\left(x\\right)'],
    ['2 * pi * f', '2\\,\\pi\\,f'],
    ['0.5 * m * v^2', '0.5\\,m\\,v^{2}'],
    ['4.7 kΩ', '4.7\\,\\mathrm{k\\Omega}'],
    ['10 µF', '10\\,\\mathrm{\\mu F}'],
    ['9.81 m/s^2', '9.81\\,\\mathrm{m}/\\mathrm{s}^{2}'],
    ['30°', '30^{\\circ}'],
    ['20 °C', '20\\,\\mathrm{{}^{\\circ}C}'],
    ['1e-12 F', '1\\times 10^{-12}\\,\\mathrm{F}'],
    ['[1, 2, 3] V', '\\left[1,\\ 2,\\ 3\\right]\\,\\mathrm{V}'],
    ['a - (b - c)', 'a - \\left(b - c\\right)'],
    ['-x^2', '-x^{2}'],
    ['f(x, y)', 'f\\left(x,\\ y\\right)'],
    ['sum(v)', '\\operatorname{sum}\\left(v\\right)'],
  ];
  for (const [expr, expected] of cases) {
    it(`${expr}`, () => {
      expect(tex(expr)).toBe(expected);
      rendersCleanly(expected);
    });
  }
});

describe('lines', () => {
  it('assignment shows name = formula = result', () => {
    const r = last(['V = 12 V', 'R = 4.7 kΩ', 'I = V / R']);
    expect(r.tex).toBe('I = \\frac{V}{R} = 2.553\\,\\mathrm{mA}');
  });

  it('a literal is not repeated as a result', () => {
    expect(last(['R_1 = 4.7 kΩ']).tex).toBe('R_{1} = 4.7\\,\\mathrm{k\\Omega}');
    expect(last(['x = 3']).tex).toBe('x = 3');
  });

  it('substitution step: R = ρL/A, the numbers, the result', () => {
    const r = last(['rho = 1.68e-8 Ω*m', 'L = 10 m', 'A = 1 mm^2', 'R = rho * L / A']);
    expect(r.tex).toBe('R = \\frac{\\rho\\,L}{A} = 168\\,\\mathrm{m\\Omega}');
    expect(r.texSteps).toBe(
      'R = \\frac{\\rho\\,L}{A} = \\frac{1.68\\times 10^{-8}\\,\\mathrm{\\Omega}\\cdot \\mathrm{m} \\cdot 10\\,\\mathrm{m}}{1\\,\\mathrm{mm}^{2}} = 168\\,\\mathrm{m\\Omega}',
    );
  });

  it('substituted quantities are bracketed under a power', () => {
    expect(last(['v = 3 m/s', 'm = 2 kg', 'E = m * v^2 / 2']).texSteps).toBe(
      'E = \\frac{m\\,v^{2}}{2} = \\frac{2\\,\\mathrm{kg} \\cdot \\left(3\\,\\mathrm{m}/\\mathrm{s}\\right)^{2}}{2} = 9\\,\\mathrm{J}',
    );
  });

  it('negative values are bracketed', () => {
    expect(last(['a = -2', 'b = 3', 'b * a']).texSteps).toBe('b\\,a = 3 \\cdot \\left(-2\\right) = -6');
  });

  it('constants with units are substituted, π is not', () => {
    expect(last(['m = 1 kg', 'm * g']).texSteps).toBe(
      'm\\,g = 1\\,\\mathrm{kg} \\cdot 9.807\\,\\mathrm{m}/\\mathrm{s}^{2} = 9.807\\,\\mathrm{N}',
    );
    expect(last(['r = 2 m', 'pi * r^2']).texSteps).toBe('\\pi\\,r^{2} = \\pi \\cdot \\left(2\\,\\mathrm{m}\\right)^{2} = 12.57\\,\\mathrm{m}^{2}');
  });

  it('no steps when there is nothing to substitute', () => {
    expect(last(['2 * 3 m']).texSteps).toBeUndefined();
    expect(last(['V = 5 V', 'V']).texSteps).toBeUndefined();
  });

  it('function definitions', () => {
    expect(last(['P(V, R) = V^2 / R']).tex).toBe('P\\left(V,\\ R\\right) = \\frac{V^{2}}{R}');
  });

  it('a line with an error still shows its formula', () => {
    const r = last(['V = 5 V', 'I = 2 A', 'V + I']);
    expect(r.error).toBeTruthy();
    expect(r.tex).toBe('V + I');
  });

  it('every line of a realistic notebook renders in KaTeX without errors', () => {
    const results = run([
      'V_in = 12 V',
      'R_1 = 4.7 kΩ',
      'I = V_in / R_1',
      'C_1 = 100 µF',
      'tau = R_1 * C_1',
      'V_C(t) = V_in * (1 - exp(-t / tau))',
      't = 0 s:0.5 s:2.5 s',
      'table(t, V_C(t))',
      'E = 2 kg * c^2',
      'F = q^2 / (4 * pi * ε0 * (1 nm)^2)',
      'solve V_C(t_x) = 10 V for t_x',
      'T = 25 °C',
      'theta = atan(1) to deg',
      'norm([3, 4] m)',
    ]);
    for (const r of results) {
      expect(r.error).toBeUndefined();
      for (const t of [r.tex, r.texSteps, ...(r.table?.headers ?? [])]) if (t) rendersCleanly(t);
    }
  });
});
