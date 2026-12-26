// The formula library: short, ready-to-use pieces of a notebook for common
// electronics calculations, each with a worked example. They are inserted
// into the current notebook (not opened as a new one). Every worked example is
// checked against a hand calculation in tests/library.test.ts.

type LibraryLine = string | { text: string; steps: true };

export type LibraryCategory = 'basics' | 'rc' | 'ac' | 'filters' | 'opamp' | 'semis' | 'power' | 'misc';

export interface LibraryEntry {
  id: string;
  category: LibraryCategory;
  title: string;
  /** One line on what it is for. */
  summary: string;
  /** Extra words to find it by (lower case). */
  keywords: string;
  lines: LibraryLine[];
}

export const CATEGORY_NAMES: Record<LibraryCategory, string> = {
  basics: 'Basics',
  rc: 'RC and RL circuits',
  ac: 'AC and resonance',
  filters: 'Filters',
  opamp: 'Operational amplifiers',
  semis: 'Diodes and transistors',
  power: 'Power and energy',
  misc: 'Other',
};

const note = (text: string) => `# ${text}`;
const steps = (text: string) => ({ text, steps: true as const });

export const LIBRARY: LibraryEntry[] = [
  {
    id: 'ohm',
    category: 'basics',
    title: "Ohm's law and power",
    summary: 'Current through a resistor and the power it turns into heat.',
    keywords: 'ohm current voltage resistance power',
    lines: [
      note("Ohm's law: I = V / R; power P = V·I"),
      'V = 12 V',
      'R = 470 Ω',
      steps('I = V / R'),
      steps('P = V * I'),
    ],
  },
  {
    id: 'divider',
    category: 'basics',
    title: 'Voltage divider',
    summary: 'Output of two resistors in series, without and with a load.',
    keywords: 'divider voltage load potentiometer',
    lines: [
      note('Unloaded: V_out = V_in·R2/(R1 + R2)'),
      'V_in = 12 V',
      'R_1 = 10 kΩ',
      'R_2 = 4.7 kΩ',
      steps('V_out = V_in * R_2 / (R_1 + R_2)'),
      note('A load R_L in parallel with R2 pulls the output down'),
      'R_L = 10 kΩ',
      steps('V_loaded = V_in * parallel(R_2, R_L) / (R_1 + parallel(R_2, R_L))'),
    ],
  },
  {
    id: 'current-divider',
    category: 'basics',
    title: 'Current divider',
    summary: 'How a current splits between two parallel resistors.',
    keywords: 'current divider parallel',
    lines: [
      note('The larger share goes through the smaller resistor: I1 = I·R2/(R1 + R2)'),
      'I_tot = 10 mA',
      'R_1 = 1 kΩ',
      'R_2 = 3 kΩ',
      steps('I_1 = I_tot * R_2 / (R_1 + R_2)'),
      steps('I_2 = I_tot * R_1 / (R_1 + R_2)'),
    ],
  },
  {
    id: 'series-parallel',
    category: 'basics',
    title: 'Resistors in series and parallel',
    summary: 'Equivalent resistance of a chain or a bank of resistors.',
    keywords: 'series parallel equivalent resistance',
    lines: [
      note('In series they add; in parallel the reciprocals add'),
      'R_s = series(1 kΩ, 2.2 kΩ, 4.7 kΩ)',
      'R_p = parallel(1 kΩ, 2.2 kΩ)',
    ],
  },
  {
    id: 'wire',
    category: 'basics',
    title: 'Resistance of a wire',
    summary: 'R = ρ·L/A for a copper wire, and the voltage it drops.',
    keywords: 'wire cable copper resistivity drop',
    lines: [
      note('Copper: ρ = 1.68×10⁻⁸ Ω·m at 20 °C'),
      'rho = 1.68e-8 Ω*m',
      'L_w = 10 m',
      'A_w = 0.5 mm^2',
      steps('R_w = rho * L_w / A_w'),
      note('Voltage lost along the wire at 2 A'),
      steps('V_drop = 2 A * R_w'),
    ],
  },
  {
    id: 'rc',
    category: 'rc',
    title: 'RC time constant',
    summary: 'Charging a capacitor through a resistor: τ, the curve, time to 90 %.',
    keywords: 'rc time constant capacitor charge tau',
    lines: [
      note('τ = R·C; after τ the capacitor has 63 % of the final voltage'),
      'V_s = 5 V',
      'R = 10 kΩ',
      'C = 100 µF',
      steps('tau = R * C'),
      'V_C(t) = V_s * (1 - exp(-t / tau))',
      'V_C(tau)',
      note('Time to reach 90 %: t = τ·ln 10'),
      steps('t_90 = tau * ln(10)'),
      'plot V_C(t) for t = 0 s to 5 s',
    ],
  },
  {
    id: 'rl',
    category: 'rc',
    title: 'RL time constant',
    summary: 'Current rising in an inductor: τ = L/R and the current at a given time.',
    keywords: 'rl inductor inductance time constant tau',
    lines: [
      note('τ = L/R; the current tends to V/R'),
      'V_s = 5 V',
      'L = 10 mH',
      'R = 100 Ω',
      steps('tau = L / R'),
      steps('I_final = V_s / R'),
      'i(t) = I_final * (1 - exp(-t / tau))',
      'i(200 µs)',
    ],
  },
  {
    id: 'cap-energy',
    category: 'rc',
    title: 'Charge and energy in a capacitor',
    summary: 'Q = C·V and E = ½·C·V².',
    keywords: 'capacitor energy charge',
    lines: [
      'C = 470 µF',
      'V = 25 V',
      steps('Q = C * V'),
      steps('E = C * V^2 / 2'),
    ],
  },
  {
    id: 'reactance',
    category: 'ac',
    title: 'Reactance of L and C',
    summary: 'X_C = 1/(2πfC) and X_L = 2πfL, also as complex impedances.',
    keywords: 'reactance impedance capacitor inductor',
    lines: [
      note('Capacitor at the mains frequency'),
      'f = 50 Hz',
      'C = 10 µF',
      steps('X_C = 1 / (2 * pi * f * C)'),
      'Z_C = ZC(C, f)',
      note('Inductor at 1 kHz'),
      'L = 10 mH',
      steps('X_L = 2 * pi * 1 kHz * L'),
      'Z_L = ZL(L, 1 kHz)',
    ],
  },
  {
    id: 'resonance',
    category: 'ac',
    title: 'LC resonance and quality factor',
    summary: 'f₀ = 1/(2π√(LC)), Q and bandwidth of a series RLC circuit.',
    keywords: 'resonance lc rlc quality factor bandwidth',
    lines: [
      'L = 10 mH',
      'C = 100 nF',
      'R = 10 Ω',
      steps('f_0 = 1 / (2 * pi * sqrt(L * C))'),
      note('Series RLC: Q = (1/R)·√(L/C), bandwidth = f₀/Q'),
      steps('Q = sqrt(L / C) / R'),
      steps('B = f_0 / Q'),
    ],
  },
  {
    id: 'rc-filter',
    category: 'filters',
    title: 'RC low-pass filter',
    summary: 'Cutoff frequency, and gain and phase at another frequency.',
    keywords: 'filter low pass cutoff bode db gain',
    lines: [
      note('Cutoff: f_c = 1/(2πRC), where the gain is −3 dB'),
      'R = 1.6 kΩ',
      'C = 100 nF',
      steps('f_c = 1 / (2 * pi * R * C)'),
      note('Gain H = 1/(1 + j·f/f_c) at 10 kHz'),
      'H(f) = 1 / (1 + j * f / f_c)',
      'abs(H(10 kHz))',
      'G_dB = 20 * log10(abs(H(10 kHz)))',
      'arg(H(10 kHz))',
    ],
  },
  {
    id: 'rc-highpass',
    category: 'filters',
    title: 'RC high-pass filter',
    summary: 'Same cutoff formula; passes high frequencies, blocks DC.',
    keywords: 'filter high pass cutoff coupling',
    lines: [
      'R = 10 kΩ',
      'C = 1 µF',
      steps('f_c = 1 / (2 * pi * R * C)'),
      note('Gain H = j·f/f_c / (1 + j·f/f_c) at 1 Hz, well below the cutoff'),
      'H(f) = (j * f / f_c) / (1 + j * f / f_c)',
      'abs(H(1 Hz))',
    ],
  },
  {
    id: 'opamp',
    category: 'opamp',
    title: 'Op-amp gain: inverting and non-inverting',
    summary: 'Gain set by two resistors, and the output for a given input.',
    keywords: 'op amp opamp operational amplifier gain inverting',
    lines: [
      note('Inverting amplifier: G = −R_f/R_in'),
      'R_f = 47 kΩ',
      'R_in = 4.7 kΩ',
      steps('G_inv = -R_f / R_in'),
      'V_out = G_inv * 0.25 V',
      note('Non-inverting amplifier: G = 1 + R_f/R_g'),
      'R_g = 4.7 kΩ',
      steps('G_non = 1 + R_f / R_g'),
      'G_non * 0.25 V',
    ],
  },
  {
    id: 'led',
    category: 'semis',
    title: 'Series resistor for an LED',
    summary: 'R = (V_s − V_F)/I_F, and the power in the resistor.',
    keywords: 'led diode resistor current limiting forward',
    lines: [
      'V_s = 5 V',
      'V_F = 2 V',
      'I_F = 20 mA',
      steps('R = (V_s - V_F) / I_F'),
      steps('P_R = (V_s - V_F) * I_F'),
    ],
  },
  {
    id: 'zener',
    category: 'semis',
    title: 'Zener regulator',
    summary: 'Series resistor that keeps the Zener conducting at full load.',
    keywords: 'zener regulator diode reference',
    lines: [
      note('R = (V_in − V_Z)/(I_L + I_Z,min)'),
      'V_in = 12 V',
      'V_Z = 5.1 V',
      'I_L = 20 mA',
      'I_Zmin = 5 mA',
      steps('R = (V_in - V_Z) / (I_L + I_Zmin)'),
      note('Worst case for the Zener: no load, all the current goes through it'),
      steps('P_Z = V_Z * (V_in - V_Z) / R'),
    ],
  },
  {
    id: 'bjt-bias',
    category: 'semis',
    title: 'Transistor bias with a voltage divider',
    summary: 'Operating point of an NPN stage: I_C and V_CE, with base current included.',
    keywords: 'transistor bjt npn bias operating point divider',
    lines: [
      'V_CC = 12 V',
      'R_1 = 47 kΩ',
      'R_2 = 10 kΩ',
      'R_C = 4.7 kΩ',
      'R_E = 1 kΩ',
      'V_BE = 0.7 V',
      'beta = 100',
      note('Replace the divider by its Thévenin equivalent'),
      steps('V_TH = V_CC * R_2 / (R_1 + R_2)'),
      steps('R_TH = parallel(R_1, R_2)'),
      steps('I_B = (V_TH - V_BE) / (R_TH + (beta + 1) * R_E)'),
      steps('I_C = beta * I_B'),
      steps('V_CE = V_CC - I_C * R_C - (beta + 1) * I_B * R_E'),
    ],
  },
  {
    id: 'power-rating',
    category: 'power',
    title: 'Power dissipation and rating',
    summary: 'P = I²·R, and whether a resistor rating has enough margin.',
    keywords: 'power dissipation rating heat resistor',
    lines: [
      'I = 20 mA',
      'R = 330 Ω',
      steps('P = I^2 * R'),
      note('A common rule: the rating should be at least twice the power (margin of 2 or more)'),
      'margin_quarter = 0.25 W / P  # under 2: a 0.25 W resistor is too small',
      'margin_half = 0.5 W / P  # a 0.5 W resistor is enough',
    ],
  },
  {
    id: 'battery',
    category: 'power',
    title: 'Battery life',
    summary: 'Hours of operation from the capacity and the average current.',
    keywords: 'battery capacity life mah',
    lines: [
      'capacity = 2000 mA*h',
      'I_avg = 50 mA',
      steps('t_life = capacity / I_avg to h'),
      note('With only 80 % of the capacity usable'),
      't_life * 0.8',
    ],
  },
  {
    id: 'decibel',
    category: 'misc',
    title: 'Decibels',
    summary: 'Voltage and power ratios in dB, and back.',
    keywords: 'decibel db gain ratio log',
    lines: [
      note('Voltage ratio: 20·log10(V2/V1); power ratio: 10·log10(P2/P1)'),
      '20 * log10(10)',
      '10 * log10(2)',
      note('From dB back to a voltage ratio: 10^(dB/20)'),
      '10^(-3 / 20)',
    ],
  },
];

/** The lines of an entry, with which ones show their steps. */
export function entryLines(e: LibraryEntry): { lines: string[]; steps: boolean[] } {
  const items = e.lines.map((l) => (typeof l === 'string' ? { text: l, steps: false } : l));
  return { lines: items.map((i) => i.text), steps: items.map((i) => i.steps) };
}

/** Lower case without diacritics: "Thévenin" and "thevenin" match. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Entries matching every word of the query, best matches first: a word in
 * the title counts more than one in the keywords or the formulas.
 */
export function searchLibrary(query: string): LibraryEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return LIBRARY;
  const scored = LIBRARY.map((e, index) => {
    const title = fold(e.title);
    const rest = fold([e.summary, e.keywords, CATEGORY_NAMES[e.category], ...entryLines(e).lines].join(' '));
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += 3;
      else if (rest.includes(w)) score += 1;
      else return { e, score: -1, index };
    }
    return { e, score, index };
  });
  return scored
    .filter((s) => s.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((s) => s.e);
}
