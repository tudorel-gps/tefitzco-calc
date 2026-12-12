// Complex numbers and phasors. Every expected value below was worked out by
// hand; the working is in the comment or the test name.
import { describe, it, expect } from 'vitest';
import { evaluateNotebook, DEFAULT_SETTINGS } from '../src/engine';
import { last, run, partsIn, valueIn } from './helpers';

const polar = { ...DEFAULT_SETTINGS, complex: 'polar' as const };

describe('complex numbers: input and arithmetic', () => {
  it('j is the imaginary unit and j² = −1', () => {
    expect(last(['j^2']).value).toBe(-1);
    expect(last(['j*j']).display).toBe('-1');
  });

  it('4j and 2 + 3j are typed directly', () => {
    expect(partsIn(last(['4j']).value)).toEqual({ re: 0, im: 4 });
    expect(last(['2 + 3j']).display).toBe('2 + 3j');
    expect(last(['2 - 3j']).display).toBe('2 - 3j');
  });

  it('(1 + 2j)(1 − 2j) = 1 + 4 = 5, a real number again', () => {
    const r = last(['(1 + 2j)*(1 - 2j)']);
    expect(r.value).toBe(5);
    expect(r.display).toBe('5');
  });

  it('(2 + 3j)/(1 − j) = (2 + 3j)(1 + j)/2 = (−1 + 5j)/2 = −0.5 + 2.5j', () => {
    const z = partsIn(last(['(2 + 3j)/(1 - j)']).value);
    expect(z.re).toBeCloseTo(-0.5, 12);
    expect(z.im).toBeCloseTo(2.5, 12);
  });

  it("Euler: e^(jπ/2) = j and e^(jπ) = −1", () => {
    expect(last(['e^(j*pi/2)']).display).toBe('1j');
    expect(last(['e^(j*pi)']).value).toBe(-1);
    expect(last(['exp(j*pi)']).value).toBe(-1);
  });

  it('a unit after brackets with numbers and j: (3 + 4j) Ω', () => {
    const r = last(['Z = (3 + 4j) Ω']);
    expect(partsIn(r.value, 'ohm')).toEqual({ re: 3, im: 4 });
    expect(r.display).toBe('(3 + 4j) Ω');
  });

  it('4j Ω and 3 Ω + 4j Ω are the same impedance', () => {
    const r = run(['a = 4j Ω', 'b = 3 Ω + 4j Ω']);
    expect(partsIn(r[0].value, 'ohm')).toEqual({ re: 0, im: 4 });
    expect(partsIn(r[1].value, 'ohm')).toEqual({ re: 3, im: 4 });
  });

  it("Ohm's law with phasors: (2 mA)·(3 + 4j) Ω = (6 + 8j) mV", () => {
    const r = last(['Z = (3 + 4j) Ω', 'I = 2 mA', 'V = I*Z']);
    expect(r.display).toBe('(6 + 8j) mV');
  });

  it('10 V / (3 + 4j) Ω = 10(3 − 4j)/25 = (1.2 − 1.6j) A = 2∠−53.13° A', () => {
    const r = run(['I = 10 V / ((3 + 4j) Ω)', 'I to polar']);
    const z = partsIn(r[0].value, 'A');
    expect(z.re).toBeCloseTo(1.2, 12);
    expect(z.im).toBeCloseTo(-1.6, 12);
    expect(r[1].display).toBe('2∠-53.13° A');
  });

  it('adding a complex voltage and a current is still an error', () => {
    expect(last(['(3 + 4j) V + 2 A']).error).toMatch(/Can't add a voltage/);
  });

  it('a variable called j takes priority, but 2j is always imaginary', () => {
    const r = run(['j = 3', '2*j', '2j']);
    expect(r[1].value).toBe(6);
    expect(partsIn(r[2].value)).toEqual({ re: 0, im: 2 });
  });

  it('a unit after brackets is only read when they hold numbers and j', () => {
    // m is a variable here, not metres: (a + 1)·m = 3·3 = 9.
    expect(last(['a = 2', 'm = 3', '(a + 1) m']).value).toBe(9);
  });
});

describe('phasors: polar form', () => {
  it('5∠30° V = 5 cos 30° + j 5 sin 30° = (4.330 + 2.5j) V (cos 30° = √3/2)', () => {
    const r = last(['V = 5∠30° V']);
    const z = partsIn(r.value, 'V');
    expect(z.re).toBeCloseTo((5 * Math.sqrt(3)) / 2, 12);
    expect(z.im).toBeCloseTo(2.5, 12);
    expect(r.display).toBe('(4.33 + 2.5j) V');
    expect(r.tex).toBe('V = 5\\angle {30}^{\\circ}\\,\\mathrm{V} = \\left(4.33 + 2.5\\mathrm{j}\\right)\\,\\mathrm{V}');
  });

  it('the unit may come before the angle: 5 V∠−30° = (4.330 − 2.5j) V', () => {
    const z = partsIn(last(['5 V∠-30°']).value, 'V');
    expect(z.re).toBeCloseTo(4.330127, 6);
    expect(z.im).toBeCloseTo(-2.5, 12);
  });

  it('an angle in radians: 2∠(π/2 rad) written as 2∠1.5708 rad ≈ 2j', () => {
    const z = partsIn(last(['2∠1.5707963267949 rad']).value);
    expect(z.re).toBe(0); // 2·cos(π/2) is rounding noise, tidied to 0
    expect(z.im).toBeCloseTo(2, 12);
  });

  it('polar(magnitude, angle) for values in variables: polar(10 V, 45°) = (7.071 + 7.071j) V', () => {
    const r = last(['U = 10 V', 'phi = 45°', 'polar(U, phi)']);
    expect(r.display).toBe('(7.071 + 7.071j) V'); // 10/√2 = 7.0711
  });

  it('a phasor without the angle unit gets a hint', () => {
    expect(last(['5∠30']).error).toMatch(/magnitude∠angle/);
  });

  it('"to polar" shows magnitude and angle: 3 + 4j = 5∠53.13° (atan(4/3) = 53.130°)', () => {
    const r = last(['Z = (3 + 4j) Ω', 'Z to polar']);
    expect(r.display).toBe('5∠53.13° Ω');
    expect(r.tex).toBe('Z = 5\\angle {53.13}^{\\circ}\\,\\mathrm{\\Omega}');
  });

  it('the polar setting applies to every line; "to rect" overrides it', () => {
    const r = run(['Z = (3 + 4j) Ω', 'Z', 'Z to rect'], polar);
    expect(r[1].display).toBe('5∠53.13° Ω');
    expect(r[2].display).toBe('(3 + 4j) Ω');
  });

  it('negative real numbers are 180° in polar form', () => {
    expect(last(['-2 + 0j to polar']).display).toBe('-2'); // real again: no angle to show
    expect(last(['z = -2 + 1e-3j', 'z to polar']).display).toBe('2∠180°');
  });
});

describe('magnitude, phase, conjugate, real and imaginary parts', () => {
  it('|3 + 4j| = 5 and arg(3 + 4j) = atan(4/3) = 53.13°', () => {
    const r = run(['Z = (3 + 4j) Ω', 'abs(Z)', 'arg(Z)', 'phase(Z)']);
    expect(r[1].display).toBe('5 Ω');
    expect(valueIn(r[2].value, 'deg')).toBeCloseTo((Math.atan(4 / 3) * 180) / Math.PI, 10);
    expect(r[2].display).toBe('53.13°');
    expect(r[3].display).toBe('53.13°');
  });

  it('arg of −1 is 180°, of −j is −90°', () => {
    expect(last(['arg(-1 + 0j)']).display).toBe('180°');
    expect(last(['arg(-1j)']).display).toBe('-90°');
  });

  it('conj, re and im keep the unit', () => {
    const r = run(['V = 5∠30° V', 'conj(V)', 're(V)', 'im(V)']);
    expect(r[1].display).toBe('(4.33 - 2.5j) V');
    expect(r[2].display).toBe('4.33 V');
    expect(r[3].display).toBe('2.5 V');
  });

  it('V·conj(V) = |V|² is real: (3 + 4j)(3 − 4j) = 25', () => {
    expect(last(['V = 3 + 4j', 'V*conj(V)']).value).toBe(25);
  });

  it('complex power S = V·conj(I): 10∠0° V and 2∠−30° A give 20∠30° VA = (17.32 + 10j) W', () => {
    const r = last(['V = 10∠0° V', 'I = 2∠-30° A', 'S = V*conj(I)']);
    const z = partsIn(r.value, 'W');
    expect(z.re).toBeCloseTo(20 * Math.cos(Math.PI / 6), 10); // 17.3205 W
    expect(z.im).toBeCloseTo(10, 10);
  });
});

describe('impedance of R, L and C', () => {
  it('ZL(10 mH, 1 kHz) = j·2π·1000·0.01 = 62.83j Ω', () => {
    const r = last(['ZL(10 mH, 1 kHz)']);
    expect(partsIn(r.value, 'ohm').im).toBeCloseTo(2 * Math.PI * 10, 10);
    expect(r.display).toBe('62.83j Ω');
  });

  it('ZC(100 nF, 1 kHz) = 1/(j·2π·1000·100×10⁻⁹) = −1591.5j Ω', () => {
    const r = last(['ZC(100 nF, 1 kHz)']);
    expect(partsIn(r.value, 'ohm').im).toBeCloseTo(-1 / (2 * Math.PI * 1e3 * 100e-9), 8);
    expect(r.display).toBe('-1.592j kΩ');
  });

  it('jωL written out gives the same result as ZL', () => {
    const r = run(['f = 1 kHz', 'L = 10 mH', 'w = 2*pi*f', 'j*w*L', 'ZL(L, f)']);
    expect(r[3].display).toBe(r[4].display);
  });

  it('an angular frequency in rad/s is used as ω: ZC(100 nF, 6283.185 rad/s) = −1591.5j Ω', () => {
    expect(last(['ZC(100 nF, 6283.185 rad/s)']).display).toBe('-1.592j kΩ');
  });

  it('a frequency sweep gives one impedance per frequency: |ZC(1 µF, [100, 1000] Hz)| = [1591.5, 159.15] Ω', () => {
    const r = last(['abs(ZC(1 µF, [100, 1000] Hz))']);
    const v = r.value as unknown[];
    expect(v).toHaveLength(2);
    expect(r.display).toBe('[1.592, 0.1592] kΩ');
  });

  it('ZL with the wrong kinds of value explains what it needs', () => {
    expect(last(['ZL(10 mH, 5 V)']).error).toMatch(/ZL\(L, f\) needs an inductance/);
    expect(last(['ZC(10 mH, 1 kHz)']).error).toMatch(/ZC\(C, f\) needs a capacitance/);
  });

  it('ZC at 0 Hz is an open circuit: division by zero', () => {
    expect(last(['ZC(1 µF, 0 Hz)']).error).toBe('Division by zero.');
  });
});

describe('series and parallel', () => {
  it('parallel(4.7 kΩ, 10 kΩ) = 4.7·10/14.7 kΩ = 3.197 kΩ', () => {
    const r = last(['parallel(4.7 kΩ, 10 kΩ)']);
    expect(valueIn(r.value, 'kohm')).toBeCloseTo(47 / 14.7, 12);
    expect(r.display).toBe('3.197 kΩ');
  });

  it('three equal resistors in parallel: 3 kΩ ∥ 3 kΩ ∥ 3 kΩ = 1 kΩ; a vector works too', () => {
    expect(last(['parallel(3 kΩ, 3 kΩ, 3 kΩ)']).display).toBe('1 kΩ');
    expect(last(['parallel([3, 3, 3] kΩ)']).display).toBe('1 kΩ');
  });

  it('a short in parallel is a short: 1 kΩ ∥ 0 Ω = 0 Ω', () => {
    expect(last(['parallel(1 kΩ, 0 Ω)']).display).toBe('0 Ω');
  });

  it('series(1 kΩ, ZL(10 mH, 1 kHz)) = (1000 + 62.83j) Ω', () => {
    expect(last(['series(1 kΩ, ZL(10 mH, 1 kHz))']).display).toBe('(1 + 0.06283j) kΩ');
  });

  it('parallel LC at 1 kHz: ZL·ZC/(ZL + ZC) = 10⁵/(−1528.7j) = 65.41j Ω (L/C = 10⁵ Ω²)', () => {
    const r = last(['f = 1 kHz', 'parallel(ZL(10 mH, f), ZC(100 nF, f))']);
    const xl = 2 * Math.PI * 1e3 * 10e-3;
    const xc = 1 / (2 * Math.PI * 1e3 * 100e-9);
    expect(partsIn(r.value, 'ohm').im).toBeCloseTo((xl * xc) / (xc - xl), 8);
    expect(r.display).toBe('65.41j Ω');
  });

  it('series RLC at resonance f0 = 1/(2π√(LC)) = 5032.9 Hz is just R', () => {
    const r = run([
      'L = 10 mH',
      'C = 100 nF',
      'f0 = 1/(2*pi*sqrt(L*C))',
      'Z = series(100 Ω, ZL(L, f0), ZC(C, f0))',
    ]);
    expect(valueIn(r[2].value, 'Hz')).toBeCloseTo(5032.92, 2);
    expect(r[3].display).toBe('100 Ω');
  });

  it('parallel adds conductances, so it needs values of one kind', () => {
    expect(last(['parallel(1 kΩ, 1 µF)']).error).toMatch(/same kind/);
  });

  it('parallel is typeset with ∥: 1 kΩ ∥ 2 kΩ = 2/3 kΩ = 666.7 Ω', () => {
    expect(last(['Z1 = 1 kΩ', 'Z2 = 2 kΩ', 'Z_p = parallel(Z1, Z2)']).tex).toBe(
      'Z_{p} = Z_{1} \\parallel Z_{2} = 666.7\\,\\mathrm{\\Omega}',
    );
  });
});

describe('an RC low-pass filter as a phasor calculation', () => {
  // R = 1 kΩ, C = 159.155 nF: fc = 1/(2πRC) = 1000 Hz. At fc, ZC = −1000j Ω and
  // H = ZC/(R + ZC) = −j/(1 − j) = (1 − j)/2: |H| = 1/√2 = 0.7071, phase −45°.
  const lines = ['R = 1 kΩ', 'C = 159.1549 nF', 'f = 1 kHz', 'H = ZC(C, f)/(R + ZC(C, f))'];

  it('H(fc) = 0.5 − 0.5j', () => {
    const z = partsIn(last(lines).value);
    expect(z.re).toBeCloseTo(0.5, 6);
    expect(z.im).toBeCloseTo(-0.5, 6);
  });

  it('|H(fc)| = 0.7071 and arg H(fc) = −45°', () => {
    const r = run([...lines, 'abs(H)', 'arg(H)', 'H to polar']);
    expect(r[4].display).toBe('0.7071');
    expect(r[5].display).toBe('-45°');
    expect(r[6].display).toBe('0.7071∠-45°');
  });
});

describe('complex values where only real numbers make sense', () => {
  it('ordering: min, max', () => {
    expect(last(['min(3 + 4j, 1)']).error).toMatch(/needs a real number, but 3 \+ 4j is complex/);
  });

  it('functions of real numbers: sin, ln, round', () => {
    expect(last(['sin(1 + 1j)']).error).toMatch(/is complex/);
    expect(last(['round(2.5j)']).error).toMatch(/is complex/);
  });

  it('plots ask for abs() or arg()', () => {
    const r = last(['f(x) = x*(1 + 1j)', 'plot f(x) for x = 0 to 1']);
    expect(r.error).toMatch(/abs\(\), arg\(\)/);
  });

  it('sqrt of a negative number says how to get the imaginary root', () => {
    expect(last(['sqrt(-9)']).error).toBe('sqrt(-9) has no real-number result. For the imaginary root, write j*sqrt(9).');
    expect(last(['j*sqrt(9)']).display).toBe('3j');
  });

  it('errors are in Romanian too', () => {
    const r = evaluateNotebook(['min(3 + 4j, 1)', '5∠30', 'ZL(1 V, 1 Hz)'], DEFAULT_SETTINGS, [], 'ro');
    expect(r[0].error).toMatch(/este nevoie de un număr real/);
    expect(r[1].error).toMatch(/Scrieți un fazor/);
    expect(r[2].error).toMatch(/are nevoie de o inductanță/);
  });
});

describe('typesetting', () => {
  it('rectangular with a unit: brackets around both parts', () => {
    expect(last(['Z = (3 + 4j) Ω']).tex).toBe('Z = \\left(3 + 4\\mathrm{j}\\right)\\,\\mathrm{\\Omega}');
  });

  it('imaginary literal with a unit', () => {
    expect(last(['X = 4j Ω']).tex).toBe('X = 4\\mathrm{j}\\,\\mathrm{\\Omega}');
  });

  it('conjugate with a bar, Re and Im, ZL as an operator name (not to be confused with a variable Z_L)', () => {
    const r = run(['V = 3 + 4j', 'conj(V)', 're(V)', 'ZL(1 H, 1 Hz)']);
    expect(r[1].tex).toMatch(/^\\overline\{V\}/);
    expect(r[2].tex).toMatch(/^\\operatorname\{Re\}/);
    expect(r[3].tex).toMatch(/^\\operatorname\{ZL\}/);
  });

  it('substituted complex values get brackets in the steps line', () => {
    // The substitution shows (3 + 4j) Ω, already bracketed with its unit.
    const r = run(['I = 2 mA', 'Z = (3 + 4j) Ω', 'V = I*Z']);
    expect(r[2].texSteps).toContain('\\left(3 + 4\\mathrm{j}\\right)\\,\\mathrm{\\Omega}');
  });

  it('a polar value needs no brackets when substituted: 10 V / 5∠53.13° Ω', () => {
    const r = run(['Z = (3 + 4j) Ω', 'I = 10 V / Z'], polar);
    expect(r[1].texSteps).toContain('\\frac{10\\,\\mathrm{V}}{5\\angle {53.13}^{\\circ}\\,\\mathrm{\\Omega}}');
    expect(r[1].display).toBe('2∠-53.13° A');
  });

  it('a negative imaginary value is bracketed when substituted: + (−159.2j Ω)', () => {
    const r = run(['R = 100 Ω', 'X = ZC(1 µF, 1 kHz)', 'Z = R + X']);
    expect(r[2].texSteps).toContain('100\\,\\mathrm{\\Omega} + \\left(-159.2\\mathrm{j}\\,\\mathrm{\\Omega}\\right)');
  });
});
