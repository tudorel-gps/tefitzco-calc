// Every example notebook is evaluated and its results are compared with
// values worked out by hand (the comment next to each line shows the working).

import { describe, expect, it } from 'vitest';
import { evaluateNotebook, type LineResult } from '../src/engine';
import { EXAMPLES, exampleDoc, type Lang } from '../src/examples';
import { valueIn } from './helpers';

function run(id: string, lang: Lang = 'en') {
  const d = exampleDoc(id, lang);
  const results = evaluateNotebook(d.lines, d.settings, d.data, lang);
  /** The result of the line with exactly this text. */
  const at = (text: string): LineResult => {
    const i = d.lines.indexOf(text);
    if (i < 0) throw new Error(`no line "${text}" in ${id}`);
    return results[i];
  };
  return { d, results, at };
}

describe('Mesh and nodal analysis', () => {
  // Meshes: (R1 + R3)·I1 − R3·I2 = V1 → 4k·I1 − 3k·I2 = 10; −R3·I1 + (R2 + R3)·I2 = 0 → I1 = 5/3·I2.
  // 4k·(5/3)·I2 − 3k·I2 = (11/3)k·I2 = 10 → I2 = 30/11 mA = 2.727 mA, I1 = 50/11 mA = 4.545 mA.
  const { at } = run('mesh');

  it('mesh currents I1 = 50/11 mA, I2 = 30/11 mA', () => {
    expect(at('solve I_1*R_1 + (I_1 - I_2)*R_3 = V_1, (I_2 - I_1)*R_3 + I_2*R_2 = 0 for I_1, I_2').display).toBe(
      'I_1 = 4.545 mA, I_2 = 2.727 mA',
    );
  });

  it('current in R3 = 20/11 mA = 1.818 mA; power (20/11 mA)²·3 kΩ = 1200/121 mW = 9.917 mW', () => {
    expect(at('I_R3 = I_1 - I_2').display).toBe('1.818 mA');
    expect(at('P_R3 = I_R3^2 * R_3').display).toBe('9.917 mW');
  });

  it('nodes: G·V = I with G = [3, −1; −1, 2] mS, I = [10, 0] mA → V = [4, 2] V; det = 5 mS²', () => {
    expect(at('V = linsolve(G, I)').display).toBe('[4, 2] V');
    expect(at('det(G)').display).toBe('5 mS²');
    expect(at('inv(G)').display).toBe('[400, 200; 200, 600] Ω');
    expect(at('G * V').display).toBe('[10, 0] mA');
  });
});

describe('Integrals, derivatives and extremes', () => {
  const { at } = run('numeric');

  it('Q = 2 mA·1 ms·(1 − e⁻⁵) = 1.987 µC; V_rms = 10 V/√2 = 7.071 V', () => {
    expect(at('Q = integral(I(t), t, 0 s, 5 ms)').display).toBe('1.987 µC');
    expect(at('V_rms = sqrt(integral((10 V * sin(2*pi*t/T))^2, t, 0 s, T) / T)').display).toBe('7.071 V');
  });

  it('dV_C/dt at 0 = 10 V / 1 ms = 10 kV/s', () => {
    expect(at('derivative(V_C(t), t, 0 s)').display).toBe('10 kV/s');
  });

  it('best load R = R_s = 50 Ω, P = (10 V)²/(4·50 Ω) = 500 mW', () => {
    expect(at('R_best = argmax(P(R), R, 1 Ω, 200 Ω)').display).toBe('50 Ω');
    expect(at('P_max = maxof(P(R), R, 1 Ω, 200 Ω)').display).toBe('500 mW');
  });

  it('mean 47.01/10 = 4.701 kΩ; Σ(x − x̄)² = 0.00289 kΩ², s = √(0.00289/9) = 17.92 Ω; s/√10 = 5.667 Ω', () => {
    expect(at('mean(R_meas)').display).toBe('4.701 kΩ');
    expect(at('std(R_meas)').display).toBe('17.92 Ω');
    expect(at('std(R_meas) / sqrt(length(R_meas))').display).toBe('5.667 Ω');
  });
});

describe('AC circuit with phasors', () => {
  // V_s = 10∠0° V, f = 1 kHz, R = 100 Ω, L = 10 mH, C = 1 µF.
  // X_L = 2π·1000·0.01 = 62.832 Ω; X_C = 1/(2π·1000·10⁻⁶) = 159.155 Ω.
  // Z = 100 + j(62.832 − 159.155) = 100 − 96.323j Ω;
  // |Z| = √(100² + 96.323²) = √19278 = 138.84 Ω; ∠Z = −atan(0.96323) = −43.93°.
  const { at } = run('ac');

  it('impedances', () => {
    expect(at('Z_L = ZL(L, f)').display).toBe('62.83j Ω');
    expect(at('Z_C = ZC(C, f)').display).toBe('-159.2j Ω');
    expect(at('Z = R + Z_L + Z_C').display).toBe('(100 - 96.32j) Ω');
    expect(at('Z to polar').display).toBe('138.8∠-43.93° Ω');
  });

  it('current I = 10 V / 138.84 Ω = 72.02 mA at +43.93°', () => {
    expect(at('I to polar').display).toBe('72.02∠43.93° mA');
  });

  it('|V_C| = 72.02 mA · 159.155 Ω = 11.46 V, more than the source', () => {
    expect(at('abs(V_C)  # more than the 10 V of the source').display).toBe('11.46 V');
  });

  it('P = |I|² R = 0.07202² · 100 = 0.5187 W; S = V·conj(I) has P as its real part', () => {
    expect(at('P = abs(I)^2 * R').display).toBe('518.7 mW');
    expect(at('S = V_s * conj(I)').display).toBe('(518.7 - 499.6j) mW');
  });

  it('f_0 = 1/(2π√(LC)) = 1/(2π·10⁻⁴ s) = 1591.5 Hz', () => {
    expect(at('f_0 = 1 / (2 * pi * sqrt(L * C))').display).toBe('1.592 kHz');
  });

  it('the plot of |I| over frequency peaks at 10 V / 100 Ω = 100 mA near f_0', () => {
    const p = at('plot I_m(f) for f = 200 Hz to 5 kHz').plot!;
    const ys = p.series[0].y.filter(Number.isFinite);
    expect(p.y.unit).toBe('mA');
    expect(Math.max(...ys)).toBeGreaterThan(99);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100.0001);
  });
});

describe('Measurement uncertainty', () => {
  const { at } = run('uncertainty');

  it('R = 5.02 V / 1.07 mA = 4.6916 kΩ; u/R = √((0.03/5.02)² + (0.01/1.07)²) = 1.109 % → ± 0.052 kΩ', () => {
    const r = at('R = V / I');
    expect(valueIn(r.value, 'kohm')).toBeCloseTo(5.02 / 1.07, 10);
    expect(valueIn(r.uncertainty as never, 'kohm')).toBeCloseTo((5.02 / 1.07) * Math.hypot(0.03 / 5.02, 0.01 / 1.07), 8);
    expect(r.display).toBe('(4.69 ± 0.05) kΩ');
    expect(at('P = V * I').display).toBe('(5.37 ± 0.06) mW'); // 5.3714 mW, same relative u
  });

  it('V_out = 12·4.71/14.69 = 3.8475 V; relative parts 0.167 %, 0.433 %, 0.340 % → u = 0.575 % = 0.0221 V', () => {
    const r = at('V_out = V_in * R2 / (R1 + R2)');
    const k = 9.98 / 14.69; // R1/(R1 + R2): the sensitivity to each resistor, in relative terms
    const rel = Math.hypot(0.02 / 12, k * (0.03 / 4.71), k * (0.05 / 9.98));
    expect(valueIn(r.value, 'V')).toBeCloseTo((12 * 4.71) / 14.69, 10);
    expect(valueIn(r.uncertainty as never, 'V')).toBeCloseTo(((12 * 4.71) / 14.69) * rel, 8);
    expect(r.display).toBe('(3.848 ± 0.022) V');
  });

  it('Monte Carlo agrees: the formula is nearly linear over the uncertainties', () => {
    // The mean of 4000 draws scatters by 0.022 V/√4000 = 0.00035 V around 3.8475 V.
    const r = at('V_out with monte carlo');
    expect(Math.abs(valueIn(r.value, 'V') - (12 * 4.71) / 14.69)).toBeLessThan(0.0015);
    expect(r.display).toMatch(/^\(3\.84[78] ± 0\.022\) V$/);
  });

  it('R_t = 10 kΩ ± 2.9 % → ± 290 Ω, which starts with 2, so two figures: ± 0.29 kΩ', () => {
    expect(at('R_t = 10 kΩ ± 2.9 %').display).toBe('(10.00 ± 0.29) kΩ');
  });
});

describe('every example', () => {
  for (const ex of EXAMPLES) {
    for (const lang of ['en', 'ro'] as Lang[]) {
      it(`${ex.id} (${lang}) runs with errors only where intended`, () => {
        const { d, results } = run(ex.id, lang);
        const errors = results.map((r, i) => (r.error ? `${d.lines[i]}: ${r.error}` : '')).filter(Boolean);
        const tourError = lang === 'ro' ? /^V_in \+ I: Nu pot aduna o tensiune/ : /^V_in \+ I: Can't add a voltage/;
        expect(errors).toEqual(ex.id === 'tour' ? [expect.stringMatching(tourError)] : []);
        expect(d.lines.length).toBe(ex.lines.length);
      });
    }
  }

  it('has the same formulas in both languages, only notes differ', () => {
    for (const ex of EXAMPLES) {
      const en = exampleDoc(ex.id, 'en').lines;
      const ro = exampleDoc(ex.id, 'ro').lines;
      en.forEach((l, i) => {
        if (!l.startsWith('#')) expect(ro[i]).toBe(l);
        else expect(ro[i].startsWith('#')).toBe(true);
      });
    }
  });
});

describe('voltage divider', () => {
  const { at } = run('divider');
  it('unloaded output, current and powers', () => {
    // 12 V · 4.7 / (10 + 4.7) = 3.8367 V
    expect(valueIn(at('V_out = V_in * R_2 / (R_1 + R_2)').value, 'V')).toBeCloseTo((12 * 4.7) / 14.7, 9);
    expect(at('V_out = V_in * R_2 / (R_1 + R_2)').display).toBe('3.837 V');
    // 12 V / 14.7 kΩ = 0.81633 mA
    expect(at('I = V_in / (R_1 + R_2)').display).toBe('816.3 µA');
    // I²R: (0.81633 mA)² · 10 kΩ = 6.664 mW; · 4.7 kΩ = 3.132 mW
    expect(at('P_1 = I^2 * R_1').display).toBe('6.664 mW');
    expect(at('P_2 = I^2 * R_2').display).toBe('3.132 mW');
  });
  it('loaded output', () => {
    // 4.7 ∥ 10 = 47/14.7 = 3.1973 kΩ; 12 · 3.1973 / 13.1973 = 2.9072 V
    expect(at('R_p = par(R_2, R_L)').display).toBe('3.197 kΩ');
    expect(valueIn(at('V_L = V_in * R_p / (R_1 + R_p)').value, 'V')).toBeCloseTo((12 * (47 / 14.7)) / (10 + 47 / 14.7), 9);
    expect(at('V_L = V_in * R_p / (R_1 + R_p)').display).toBe('2.907 V');
    // (3.83673 − 2.90720) / 3.83673 = 24.23 %
    expect(at('drop = (V_out - V_L) / V_out * 100 # percent').display).toBe('24.23');
  });
  it('R_2 for 5 V', () => {
    // 12 R / (10k + R) = 5 -> 7 R = 50k -> R = 7.1429 kΩ
    expect(valueIn(at('solve V_in * R_x / (R_1 + R_x) = 5 V for R_x near 5 kΩ').value, 'kohm')).toBeCloseTo(50 / 7, 6);
  });
  it('plot of output against load', () => {
    const p = at('plot V_load(R), V_out for R = 1 kΩ to 100 kΩ').plot!;
    expect(p.x.unitLabel).toBe('[kΩ]');
    // at R_L = 1 kΩ: 4.7∥1 = 0.82456 kΩ; 12 · 0.82456 / 10.82456 = 0.9141 V
    expect(p.series[0].y[0]).toBeCloseTo((12 * (4.7 / 5.7)) / (10 + 4.7 / 5.7), 6);
  });
});

describe('RC circuit', () => {
  const { at } = run('rc');
  it('time constant and voltages', () => {
    // 10 kΩ · 47 µF = 0.47 s
    expect(at('tau = R * C').display).toBe('470 ms');
    // 5 V · (1 − e⁻¹) = 3.1606 V; 5 V · (1 − e⁻⁵) = 4.9663 V
    expect(valueIn(at('V_C(tau)').value, 'V')).toBeCloseTo(5 * (1 - Math.exp(-1)), 9);
    expect(at('V_C(tau)').display).toBe('3.161 V');
    expect(at('V_C(5 * tau)').display).toBe('4.966 V');
  });
  it('time to 90 %, by formula and by solving', () => {
    // 0.47 s · ln 10 = 1.0822 s
    expect(valueIn(at('t_90 = tau * ln(10)').value, 's')).toBeCloseTo(0.47 * Math.log(10), 9);
    expect(valueIn(at('solve V_C(t_s) = 0.9 * V_s for t_s').value, 's')).toBeCloseTo(0.47 * Math.log(10), 6);
    expect(at('t_90 = tau * ln(10)').display).toBe('1.082 s');
  });
  it('energy and cut-off frequency', () => {
    // ½ · 47 µF · (5 V)² = 587.5 µJ
    expect(at('E = 0.5 * C * V_s^2').display).toBe('587.5 µJ');
    // 1 / (2π · 0.47 s) = 0.33863 Hz
    expect(valueIn(at('f_c = 1 / (2 * pi * R * C)').value, 'Hz')).toBeCloseTo(1 / (2 * Math.PI * 0.47), 9);
    expect(at('f_c = 1 / (2 * pi * R * C)').display).toBe('338.6 mHz');
  });
  it('current plot starts at V_s / R = 500 µA', () => {
    const p = at('plot I_C(t) for t = 0 to 2.5 s').plot!;
    expect(p.y.unitLabel).toBe('[µA]');
    expect(p.series[0].y[0]).toBeCloseTo(500, 9);
  });
  it('measured data plots against the model', () => {
    expect(at('meas = csv').display).toBe('7 rows; columns meas.t, meas.V');
    const p = at('plot V_C(t), meas.V vs meas.t for t = 0 to 2.5 s').plot!;
    expect(p.series.map((s) => s.style)).toEqual(['line', 'points']);
  });
});

describe('resistor power rating', () => {
  const { at } = run('power');
  it('dissipation and rating', () => {
    // (24 V)² / 1 kΩ = 0.576 W; twice that is 1.152 W, so the 2 W size
    expect(at('P = V^2 / R').display).toBe('576 mW');
    expect(at('P_min = 2 * P').display).toBe('1.152 W');
    // 0.576 / 2 = 28.8 %
    expect(at('load = P / P_rated * 100 # percent of rating').display).toBe('28.8');
  });
  it('LED series resistor', () => {
    // (5 − 2) V / 20 mA = 150 Ω; (20 mA)² · 150 Ω = 60 mW
    expect(at('R_s = (V_supply - V_f) / I_LED').display).toBe('150 Ω');
    expect(at('P_s = I_LED^2 * R_s').display).toBe('60 mW');
  });
  it('limits of a 0.25 W, 470 Ω resistor', () => {
    // √(0.25 · 470) = 10.840 V; √(0.25 / 470) = 23.063 mA
    expect(valueIn(at('V_max = sqrt(0.25 W * 470 Ω)').value, 'V')).toBeCloseTo(Math.sqrt(117.5), 9);
    expect(at('V_max = sqrt(0.25 W * 470 Ω)').display).toBe('10.84 V');
    expect(at('I_max = sqrt(0.25 W / 470 Ω)').display).toBe('23.06 mA');
  });
  it('power plot reaches 2.5 W at 50 V', () => {
    const p = at('plot v^2 / R, P_rated for v = 0 to 50 V').plot!;
    expect(p.y.unitLabel).toBe('[W]');
    expect(p.series[0].y[p.series[0].y.length - 1]).toBeCloseTo(2.5, 9);
  });
});

describe('beam deflection', () => {
  const { at } = run('beam');
  it('second moment of area', () => {
    // 0.05 m · (0.1 m)³ / 12 = 4.1667×10⁻⁶ m⁴
    expect(valueIn(at('I = b * h^3 / 12').value, 'm^4')).toBeCloseTo(4.1667e-6, 9);
    expect(at('I = b * h^3 / 12').display).toBe('4.167×10⁻⁶ m⁴');
  });
  it('deflection, moment and stress', () => {
    // 10 kN · (3 m)³ / (48 · 200 GPa · 4.1667×10⁻⁶ m⁴) = 270 000 / 40 000 000 m = 6.75 mm
    expect(at('delta = F * L^3 / (48 * E * I) to mm').display).toBe('6.75 mm');
    // 10 kN · 3 m / 4 = 7.5 kN·m
    expect(at('M = F * L / 4 to kN*m').display).toBe('7.5 kN·m');
    // 7500 N·m · 0.05 m / 4.1667×10⁻⁶ m⁴ = 90 MPa
    expect(valueIn(at('sigma = M * (h / 2) / I').value, 'MPa')).toBeCloseTo(90, 6);
    expect(at('sigma = M * (h / 2) / I').display).toBe('90 MPa');
    // 3000 mm / 360 = 8.333 mm (6.75 mm is within the limit)
    expect(at('delta_max = L / 360 to mm').display).toBe('8.333 mm');
  });
  it('deflected shape peaks at the mid-span value', () => {
    const p = at('plot y(x) for x = 0 to 1.5 m').plot!;
    expect(p.y.unitLabel).toBe('[mm]');
    expect(p.series[0].y[p.series[0].y.length - 1]).toBeCloseTo(6.75, 9);
  });
});

describe('unit conversion cheat sheet', () => {
  const { at, d } = run('units');
  it('uses 5 significant figures', () => {
    expect(d.settings.sigFigs).toBe(5);
  });
  const cases: [string, string][] = [
    ['1 in to mm', '25.4 mm'], // exact
    ['1 ft to m', '0.3048 m'], // exact
    ['1 mi to km', '1.6093 km'], // 1.609344 exact
    ['1 ft^2 to m^2', '0.092903 m²'], // 0.3048² = 0.09290304
    ['1 gal to L', '3.7854 L'], // US gallon 3.785411784 L
    ['1 lb to kg', '0.45359 kg'], // 0.45359237 exact
    ['1 lbf to N', '4.4482 N'], // 0.45359237 · 9.80665 = 4.4482216
    ['1 psi to kPa', '6.8948 kPa'], // 4.4482216 N / (0.0254 m)² = 6894.76 Pa
    ['1 bar to psi', '14.504 psi'], // 100 000 / 6894.757 = 14.5038
    ['1 atm to kPa', '101.33 kPa'], // 101 325 Pa
    ['1 kWh to MJ', '3.6 MJ'], // 1000 W · 3600 s
    ['1 BTU to J', '1055.1 J'], // international table BTU 1055.056 J
    ['1 hp to W', '745.7 W'], // mechanical horsepower 745.6999 W
    ['1 Wh to J', '3600 J'],
    ['100 km/h to m/s', '27.778 m/s'], // 100 000 / 3600
    ['60 mi/h to km/h', '96.561 km/h'], // 60 · 1.609344
    ['1 rad to deg', '57.296°'], // 180 / π
    ['100 °C to °F', '212 °F'],
    ['0 °C to K', '273.15 K'],
    ['-40 °F to °C', '-40 °C'],
  ];
  for (const [line, shown] of cases) {
    it(line, () => expect(at(line).display).toBe(shown));
  }
});
