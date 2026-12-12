// The formula library. Every worked example is checked against a hand
// calculation (the working is in each test's name); every entry must run
// without errors in both languages.
import { describe, it, expect } from 'vitest';
import { evaluateNotebook } from '../src/engine';
import { LIBRARY, entryLines, entryText, searchLibrary, fold, CATEGORY_NAMES } from '../src/library';

function run(id: string, lang: 'en' | 'ro' = 'en') {
  const e = LIBRARY.find((x) => x.id === id)!;
  const { lines } = entryLines(e, lang);
  const results = evaluateNotebook(lines, undefined, [], lang);
  const at = (text: string) => {
    const i = lines.indexOf(text);
    if (i < 0) throw new Error(`no line ${text}`);
    return results[i];
  };
  return { lines, results, at };
}

describe('every library entry', () => {
  for (const e of LIBRARY) {
    for (const lang of ['en', 'ro'] as const) {
      it(`${e.id} (${lang}) runs without errors`, () => {
        const { results, lines } = run(e.id, lang);
        expect(results.map((r, i) => (r.error ? `${lines[i]}: ${r.error}` : '')).filter(Boolean)).toEqual([]);
      });
    }
  }

  it('has a title, a summary and a category in both languages, and a unique id', () => {
    const ids = new Set<string>();
    for (const e of LIBRARY) {
      expect(ids.has(e.id)).toBe(false);
      ids.add(e.id);
      for (const lang of ['en', 'ro'] as const) {
        const t = entryText(e, lang);
        expect(t.title.length).toBeGreaterThan(3);
        expect(t.summary.length).toBeGreaterThan(10);
        expect(t.category).toBe(CATEGORY_NAMES[e.category][lang === 'ro' ? 1 : 0]);
      }
    }
  });

  it('notes differ between languages but formulas are the same', () => {
    for (const e of LIBRARY) {
      const en = entryLines(e, 'en').lines;
      const ro = entryLines(e, 'ro').lines;
      expect(ro.length).toBe(en.length);
      en.forEach((l, i) => {
        if (!l.startsWith('#')) expect(ro[i]).toBe(l);
      });
    }
  });
});

describe('worked examples, checked by hand', () => {
  it("Ohm: 12 V / 470 Ω = 25.53 mA; P = 12 V · 25.53 mA = 306.4 mW", () => {
    const { at } = run('ohm');
    expect(at('I = V / R').display).toBe('25.53 mA');
    expect(at('P = V * I').display).toBe('306.4 mW');
  });

  it('divider: 12·4.7/14.7 = 3.837 V; loaded, 4.7 ∥ 10 = 3.197 kΩ, 12·3.197/13.197 = 2.907 V', () => {
    const { at } = run('divider');
    expect(at('V_out = V_in * R_2 / (R_1 + R_2)').display).toBe('3.837 V');
    expect(at('V_loaded = V_in * parallel(R_2, R_L) / (R_1 + parallel(R_2, R_L))').display).toBe('2.907 V');
  });

  it('current divider: 10 mA·3/4 = 7.5 mA and 10 mA·1/4 = 2.5 mA', () => {
    const { at } = run('current-divider');
    expect(at('I_1 = I_tot * R_2 / (R_1 + R_2)').display).toBe('7.5 mA');
    expect(at('I_2 = I_tot * R_1 / (R_1 + R_2)').display).toBe('2.5 mA');
  });

  it('series 1 + 2.2 + 4.7 = 7.9 kΩ; parallel 1·2.2/3.2 = 0.6875 kΩ', () => {
    const { at } = run('series-parallel');
    expect(at('R_s = series(1 kΩ, 2.2 kΩ, 4.7 kΩ)').display).toBe('7.9 kΩ');
    expect(at('R_p = parallel(1 kΩ, 2.2 kΩ)').display).toBe('687.5 Ω');
  });

  it('wire: 1.68×10⁻⁸·10/0.5×10⁻⁶ = 0.336 Ω; at 2 A it drops 0.672 V', () => {
    const { at } = run('wire');
    expect(at('R_w = rho * L_w / A_w').display).toBe('336 mΩ');
    expect(at('V_drop = 2 A * R_w').display).toBe('672 mV');
  });

  it('RC: τ = 10 kΩ·100 µF = 1 s; V_C(τ) = 5·(1 − e⁻¹) = 3.161 V; t₉₀ = ln 10 s = 2.303 s', () => {
    const { at } = run('rc');
    expect(at('tau = R * C').display).toBe('1 s');
    expect(at('V_C(tau)').display).toBe('3.161 V');
    expect(at('t_90 = tau * ln(10)').display).toBe('2.303 s');
  });

  it('RL: τ = 10 mH/100 Ω = 100 µs; final 50 mA; i(200 µs) = 50·(1 − e⁻²) = 43.23 mA', () => {
    const { at } = run('rl');
    expect(at('tau = L / R').display).toBe('100 µs');
    expect(at('I_final = V_s / R').display).toBe('50 mA');
    expect(at('i(200 µs)').display).toBe('43.23 mA');
  });

  it('capacitor: Q = 470 µF·25 V = 11.75 mC; E = ½·470 µF·625 V² = 146.9 mJ', () => {
    const { at } = run('cap-energy');
    expect(at('Q = C * V').display).toBe('11.75 mC');
    expect(at('E = C * V^2 / 2').display).toBe('146.9 mJ');
  });

  it('reactance: 1/(2π·50·10⁻⁵) = 318.3 Ω; 2π·1000·0.01 = 62.83 Ω', () => {
    const { at } = run('reactance');
    expect(at('X_C = 1 / (2 * pi * f * C)').display).toBe('318.3 Ω');
    expect(at('Z_C = ZC(C, f)').display).toBe('-318.3j Ω');
    expect(at('X_L = 2 * pi * 1 kHz * L').display).toBe('62.83 Ω');
  });

  it('resonance: f₀ = 1/(2π·√(10⁻⁹)) = 5.033 kHz; Q = √(10⁵)/10 = 31.62; B = 5033/31.62 = 159.2 Hz', () => {
    const { at } = run('resonance');
    expect(at('f_0 = 1 / (2 * pi * sqrt(L * C))').display).toBe('5.033 kHz');
    expect(at('Q = sqrt(L / C) / R').display).toBe('31.62');
    expect(at('B = f_0 / Q').display).toBe('159.2 Hz');
  });

  it('low-pass: f_c = 1/(2π·1.6×10⁻⁴) = 994.7 Hz; at 10 kHz |H| = 1/√(1 + 10.05²) = 0.09898 = −20.09 dB, phase −atan(10.05) = −84.32°', () => {
    const { at } = run('rc-filter');
    expect(at('f_c = 1 / (2 * pi * R * C)').display).toBe('994.7 Hz');
    expect(at('abs(H(10 kHz))').display).toBe('0.09898');
    expect(at('G_dB = 20 * log10(abs(H(10 kHz)))').display).toBe('-20.09');
    expect(at('arg(H(10 kHz))').display).toBe('-84.32°');
  });

  it('high-pass: f_c = 1/(2π·0.01) = 15.92 Hz; at 1 Hz |H| = 0.06283/√(1 + 0.06283²) = 0.06271', () => {
    const { at } = run('rc-highpass');
    expect(at('f_c = 1 / (2 * pi * R * C)').display).toBe('15.92 Hz');
    expect(at('abs(H(1 Hz))').display).toBe('0.06271');
  });

  it('op-amp: −47/4.7 = −10, −10·0.25 V = −2.5 V; 1 + 47/4.7 = 11, 11·0.25 V = 2.75 V', () => {
    const { at } = run('opamp');
    expect(at('G_inv = -R_f / R_in').display).toBe('-10');
    expect(at('V_out = G_inv * 0.25 V').display).toBe('-2.5 V');
    expect(at('G_non = 1 + R_f / R_g').display).toBe('11');
    expect(at('G_non * 0.25 V').display).toBe('2.75 V');
  });

  it('LED: (5 − 2) V / 20 mA = 150 Ω; 3 V·20 mA = 60 mW', () => {
    const { at } = run('led');
    expect(at('R = (V_s - V_F) / I_F').display).toBe('150 Ω');
    expect(at('P_R = (V_s - V_F) * I_F').display).toBe('60 mW');
  });

  it('Zener: 6.9 V / 25 mA = 276 Ω; with no load the Zener takes 25 mA: 5.1 V·25 mA = 127.5 mW', () => {
    const { at } = run('zener');
    expect(at('R = (V_in - V_Z) / (I_L + I_Zmin)').display).toBe('276 Ω');
    expect(at('P_Z = V_Z * (V_in - V_Z) / R').display).toBe('127.5 mW');
  });

  it('BJT: V_TH = 12·10/57 = 2.105 V, R_TH = 470/57 = 8.246 kΩ, I_B = 1.405/109.25 = 12.86 µA, I_C = 1.286 mA, V_CE = 12 − 6.046 − 1.299 = 4.655 V', () => {
    const { at } = run('bjt-bias');
    expect(at('V_TH = V_CC * R_2 / (R_1 + R_2)').display).toBe('2.105 V');
    expect(at('R_TH = parallel(R_1, R_2)').display).toBe('8.246 kΩ');
    expect(at('I_B = (V_TH - V_BE) / (R_TH + (beta + 1) * R_E)').display).toBe('12.86 µA');
    expect(at('I_C = beta * I_B').display).toBe('1.286 mA');
    expect(at('V_CE = V_CC - I_C * R_C - (beta + 1) * I_B * R_E').display).toBe('4.655 V');
  });

  it('power: (20 mA)²·330 Ω = 132 mW; 0.25 W gives a margin of 1.894, 0.5 W of 3.788', () => {
    const { at } = run('power-rating');
    expect(at('P = I^2 * R').display).toBe('132 mW');
    expect(at('margin_quarter = 0.25 W / P  # under 2: a 0.25 W resistor is too small').display).toBe('1.894');
    expect(at('margin_half = 0.5 W / P  # a 0.5 W resistor is enough').display).toBe('3.788');
  });

  it('battery: 2000 mAh / 50 mA = 40 h; 80 % of it is 32 h', () => {
    const { at } = run('battery');
    expect(at('t_life = capacity / I_avg to h').display).toBe('40 h');
    expect(at('t_life * 0.8').display).toBe('32 h');
  });

  it('decibels: 20·log10(10) = 20; 10·log10(2) = 3.010; 10^(−3/20) = 0.7079', () => {
    const { at } = run('decibel');
    expect(at('20 * log10(10)').display).toBe('20');
    expect(at('10 * log10(2)').display).toBe('3.01');
    expect(at('10^(-3 / 20)').display).toBe('0.7079');
  });
});

describe('searching the library', () => {
  const ids = (q: string, lang: 'en' | 'ro' = 'en') => searchLibrary(q, lang).map((e) => e.id);

  it('an empty search lists everything in order', () => {
    expect(ids('')).toEqual(LIBRARY.map((e) => e.id));
  });

  it('finds by title word, best match first', () => {
    expect(ids('divider')[0]).toBe('divider');
    expect(ids('divider')).toContain('current-divider');
  });

  it('every word must match', () => {
    // The voltage divider says nothing about current; the transistor bias entry mentions both words.
    expect(ids('current divider')[0]).toBe('current-divider');
    expect(ids('current divider')).not.toContain('divider');
    expect(ids('divider zzz')).toEqual([]);
  });

  it('ignores case and Romanian diacritics, in either direction', () => {
    expect(ids('REZONANȚA', 'ro')).toEqual(ids('rezonanta', 'ro'));
    expect(ids('rezonanta', 'ro')[0]).toBe('resonance');
    expect(fold('Țânțar Știință')).toBe('tantar stiinta');
  });

  it('finds an English word with the page in Romanian, and the reverse', () => {
    expect(ids('transistor', 'ro')[0]).toBe('bjt-bias');
    expect(ids('tranzistor', 'en')[0]).toBe('bjt-bias');
  });

  it('finds by a symbol in the formulas', () => {
    expect(ids('V_BE')).toEqual(['bjt-bias']);
  });
});
