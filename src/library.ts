// The formula library: short, ready-to-use pieces of a notebook for common
// electronics calculations, each with a worked example. They are inserted
// into the current notebook (not opened as a new one). Notes come in English
// and Romanian; formulas are the same in both. Every worked example is
// checked against a hand calculation in tests/library.test.ts.

import type { Lang } from './examples';

type LibraryLine = string | [string, string] | { text: string; steps: true };

export type LibraryCategory = 'basics' | 'rc' | 'ac' | 'filters' | 'opamp' | 'semis' | 'power' | 'misc';

export interface LibraryEntry {
  id: string;
  category: LibraryCategory;
  title: [string, string];
  /** One line on what it is for. */
  summary: [string, string];
  /** Extra words to find it by (both languages, lower case). */
  keywords: string;
  lines: LibraryLine[];
}

export const CATEGORY_NAMES: Record<LibraryCategory, [string, string]> = {
  basics: ['Basics', 'Noțiuni de bază'],
  rc: ['RC and RL circuits', 'Circuite RC și RL'],
  ac: ['AC and resonance', 'Curent alternativ și rezonanță'],
  filters: ['Filters', 'Filtre'],
  opamp: ['Operational amplifiers', 'Amplificatoare operaționale'],
  semis: ['Diodes and transistors', 'Diode și tranzistoare'],
  power: ['Power and energy', 'Putere și energie'],
  misc: ['Other', 'Altele'],
};

const note = (en: string, ro: string): [string, string] => [`# ${en}`, `# ${ro}`];
const steps = (text: string) => ({ text, steps: true as const });

export const LIBRARY: LibraryEntry[] = [
  {
    id: 'ohm',
    category: 'basics',
    title: ["Ohm's law and power", 'Legea lui Ohm și puterea'],
    summary: ['Current through a resistor and the power it turns into heat.', 'Curentul printr-un rezistor și puterea transformată în căldură.'],
    keywords: 'ohm current voltage resistance curent tensiune rezistenta putere power',
    lines: [
      note("Ohm's law: I = V / R; power P = V·I", 'Legea lui Ohm: I = V / R; puterea P = V·I'),
      'V = 12 V',
      'R = 470 Ω',
      steps('I = V / R'),
      steps('P = V * I'),
    ],
  },
  {
    id: 'divider',
    category: 'basics',
    title: ['Voltage divider', 'Divizor de tensiune'],
    summary: ['Output of two resistors in series, without and with a load.', 'Ieșirea a două rezistoare în serie, fără și cu sarcină.'],
    keywords: 'divider divizor voltage tensiune load sarcina potentiometer',
    lines: [
      note('Unloaded: V_out = V_in·R2/(R1 + R2)', 'Fără sarcină: V_out = V_in·R2/(R1 + R2)'),
      'V_in = 12 V',
      'R_1 = 10 kΩ',
      'R_2 = 4.7 kΩ',
      steps('V_out = V_in * R_2 / (R_1 + R_2)'),
      note('A load R_L in parallel with R2 pulls the output down', 'O sarcină R_L în paralel cu R2 coboară ieșirea'),
      'R_L = 10 kΩ',
      steps('V_loaded = V_in * parallel(R_2, R_L) / (R_1 + parallel(R_2, R_L))'),
    ],
  },
  {
    id: 'current-divider',
    category: 'basics',
    title: ['Current divider', 'Divizor de curent'],
    summary: ['How a current splits between two parallel resistors.', 'Cum se împarte un curent între două rezistoare în paralel.'],
    keywords: 'current divider divizor curent parallel paralel',
    lines: [
      note('The larger share goes through the smaller resistor: I1 = I·R2/(R1 + R2)', 'Partea mai mare trece prin rezistorul mai mic: I1 = I·R2/(R1 + R2)'),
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
    title: ['Resistors in series and parallel', 'Rezistoare în serie și în paralel'],
    summary: ['Equivalent resistance of a chain or a bank of resistors.', 'Rezistența echivalentă a unui lanț sau a unui grup de rezistoare.'],
    keywords: 'series parallel serie paralel equivalent echivalent resistance rezistenta',
    lines: [
      note('In series they add; in parallel the reciprocals add', 'În serie se adună; în paralel se adună inversele'),
      'R_s = series(1 kΩ, 2.2 kΩ, 4.7 kΩ)',
      'R_p = parallel(1 kΩ, 2.2 kΩ)',
    ],
  },
  {
    id: 'wire',
    category: 'basics',
    title: ['Resistance of a wire', 'Rezistența unui conductor'],
    summary: ['R = ρ·L/A for a copper wire, and the voltage it drops.', 'R = ρ·L/A pentru un fir de cupru și căderea de tensiune pe el.'],
    keywords: 'wire cable fir cablu copper cupru resistivity rezistivitate drop cadere',
    lines: [
      note('Copper: ρ = 1.68×10⁻⁸ Ω·m at 20 °C', 'Cupru: ρ = 1,68×10⁻⁸ Ω·m la 20 °C'),
      'rho = 1.68e-8 Ω*m',
      'L_w = 10 m',
      'A_w = 0.5 mm^2',
      steps('R_w = rho * L_w / A_w'),
      note('Voltage lost along the wire at 2 A', 'Tensiunea pierdută pe fir la 2 A'),
      steps('V_drop = 2 A * R_w'),
    ],
  },
  {
    id: 'rc',
    category: 'rc',
    title: ['RC time constant', 'Constanta de timp RC'],
    summary: ['Charging a capacitor through a resistor: τ, the curve, time to 90 %.', 'Încărcarea unui condensator printr-un rezistor: τ, curba, timpul până la 90 %.'],
    keywords: 'rc time constant constanta timp capacitor condensator charge incarcare tau',
    lines: [
      note('τ = R·C; after τ the capacitor has 63 % of the final voltage', 'τ = R·C; după τ condensatorul are 63 % din tensiunea finală'),
      'V_s = 5 V',
      'R = 10 kΩ',
      'C = 100 µF',
      steps('tau = R * C'),
      'V_C(t) = V_s * (1 - exp(-t / tau))',
      'V_C(tau)',
      note('Time to reach 90 %: t = τ·ln 10', 'Timpul până la 90 %: t = τ·ln 10'),
      steps('t_90 = tau * ln(10)'),
      'plot V_C(t) for t = 0 s to 5 s',
    ],
  },
  {
    id: 'rl',
    category: 'rc',
    title: ['RL time constant', 'Constanta de timp RL'],
    summary: ['Current rising in an inductor: τ = L/R and the current at a given time.', 'Creșterea curentului într-o bobină: τ = L/R și curentul la un moment dat.'],
    keywords: 'rl inductor bobina inductance inductanta time constant constanta timp tau',
    lines: [
      note('τ = L/R; the current tends to V/R', 'τ = L/R; curentul tinde spre V/R'),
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
    title: ['Charge and energy in a capacitor', 'Sarcina și energia unui condensator'],
    summary: ['Q = C·V and E = ½·C·V².', 'Q = C·V și E = ½·C·V².'],
    keywords: 'capacitor condensator energy energie charge sarcina',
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
    title: ['Reactance of L and C', 'Reactanța lui L și C'],
    summary: ['X_C = 1/(2πfC) and X_L = 2πfL, also as complex impedances.', 'X_C = 1/(2πfC) și X_L = 2πfL, și ca impedanțe complexe.'],
    keywords: 'reactance reactanta impedance impedanta capacitor inductor condensator bobina',
    lines: [
      note('Capacitor at the mains frequency', 'Condensator la frecvența rețelei'),
      'f = 50 Hz',
      'C = 10 µF',
      steps('X_C = 1 / (2 * pi * f * C)'),
      'Z_C = ZC(C, f)',
      note('Inductor at 1 kHz', 'Bobină la 1 kHz'),
      'L = 10 mH',
      steps('X_L = 2 * pi * 1 kHz * L'),
      'Z_L = ZL(L, 1 kHz)',
    ],
  },
  {
    id: 'resonance',
    category: 'ac',
    title: ['LC resonance and quality factor', 'Rezonanța LC și factorul de calitate'],
    summary: ['f₀ = 1/(2π√(LC)), Q and bandwidth of a series RLC circuit.', 'f₀ = 1/(2π√(LC)), Q și banda unui circuit RLC serie.'],
    keywords: 'resonance rezonanta lc rlc quality factor calitate bandwidth banda',
    lines: [
      'L = 10 mH',
      'C = 100 nF',
      'R = 10 Ω',
      steps('f_0 = 1 / (2 * pi * sqrt(L * C))'),
      note('Series RLC: Q = (1/R)·√(L/C), bandwidth = f₀/Q', 'RLC serie: Q = (1/R)·√(L/C), banda = f₀/Q'),
      steps('Q = sqrt(L / C) / R'),
      steps('B = f_0 / Q'),
    ],
  },
  {
    id: 'rc-filter',
    category: 'filters',
    title: ['RC low-pass filter', 'Filtru RC trece-jos'],
    summary: ['Cutoff frequency, and gain and phase at another frequency.', 'Frecvența de tăiere, amplificarea și faza la altă frecvență.'],
    keywords: 'filter filtru low pass trece jos cutoff taiere bode db gain amplificare',
    lines: [
      note('Cutoff: f_c = 1/(2πRC), where the gain is −3 dB', 'Tăiere: f_c = 1/(2πRC), unde amplificarea este −3 dB'),
      'R = 1.6 kΩ',
      'C = 100 nF',
      steps('f_c = 1 / (2 * pi * R * C)'),
      note('Gain H = 1/(1 + j·f/f_c) at 10 kHz', 'Amplificarea H = 1/(1 + j·f/f_c) la 10 kHz'),
      'H(f) = 1 / (1 + j * f / f_c)',
      'abs(H(10 kHz))',
      'G_dB = 20 * log10(abs(H(10 kHz)))',
      'arg(H(10 kHz))',
    ],
  },
  {
    id: 'rc-highpass',
    category: 'filters',
    title: ['RC high-pass filter', 'Filtru RC trece-sus'],
    summary: ['Same cutoff formula; passes high frequencies, blocks DC.', 'Aceeași formulă a tăierii; trece frecvențele înalte, blochează curentul continuu.'],
    keywords: 'filter filtru high pass trece sus cutoff taiere coupling cuplaj',
    lines: [
      'R = 10 kΩ',
      'C = 1 µF',
      steps('f_c = 1 / (2 * pi * R * C)'),
      note('Gain H = j·f/f_c / (1 + j·f/f_c) at 1 Hz, well below the cutoff', 'Amplificarea H = j·f/f_c / (1 + j·f/f_c) la 1 Hz, mult sub tăiere'),
      'H(f) = (j * f / f_c) / (1 + j * f / f_c)',
      'abs(H(1 Hz))',
    ],
  },
  {
    id: 'opamp',
    category: 'opamp',
    title: ['Op-amp gain: inverting and non-inverting', 'Amplificarea AO: inversor și neinversor'],
    summary: ['Gain set by two resistors, and the output for a given input.', 'Amplificarea stabilită de două rezistoare și ieșirea pentru o intrare dată.'],
    keywords: 'op amp opamp operational operațional amplifier amplificator gain amplificare inverting inversor',
    lines: [
      note('Inverting amplifier: G = −R_f/R_in', 'Amplificator inversor: G = −R_f/R_in'),
      'R_f = 47 kΩ',
      'R_in = 4.7 kΩ',
      steps('G_inv = -R_f / R_in'),
      'V_out = G_inv * 0.25 V',
      note('Non-inverting amplifier: G = 1 + R_f/R_g', 'Amplificator neinversor: G = 1 + R_f/R_g'),
      'R_g = 4.7 kΩ',
      steps('G_non = 1 + R_f / R_g'),
      'G_non * 0.25 V',
    ],
  },
  {
    id: 'led',
    category: 'semis',
    title: ['Series resistor for an LED', 'Rezistor serie pentru un LED'],
    summary: ['R = (V_s − V_F)/I_F, and the power in the resistor.', 'R = (V_s − V_F)/I_F și puterea în rezistor.'],
    keywords: 'led diode dioda resistor rezistor current limiting limitare forward',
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
    title: ['Zener regulator', 'Stabilizator cu diodă Zener'],
    summary: ['Series resistor that keeps the Zener conducting at full load.', 'Rezistorul serie care ține dioda Zener în conducție la sarcină maximă.'],
    keywords: 'zener regulator stabilizator diode dioda reference referinta',
    lines: [
      note('R = (V_in − V_Z)/(I_L + I_Z,min)', 'R = (V_in − V_Z)/(I_L + I_Z,min)'),
      'V_in = 12 V',
      'V_Z = 5.1 V',
      'I_L = 20 mA',
      'I_Zmin = 5 mA',
      steps('R = (V_in - V_Z) / (I_L + I_Zmin)'),
      note('Worst case for the Zener: no load, all the current goes through it', 'Cazul cel mai greu pentru Zener: fără sarcină, tot curentul trece prin ea'),
      steps('P_Z = V_Z * (V_in - V_Z) / R'),
    ],
  },
  {
    id: 'bjt-bias',
    category: 'semis',
    title: ['Transistor bias with a voltage divider', 'Polarizarea tranzistorului cu divizor'],
    summary: ['Operating point of an NPN stage: I_C and V_CE, with base current included.', 'Punctul de funcționare al unui etaj NPN: I_C și V_CE, cu curentul de bază inclus.'],
    keywords: 'transistor tranzistor bjt npn bias polarizare operating point punct functionare divider',
    lines: [
      'V_CC = 12 V',
      'R_1 = 47 kΩ',
      'R_2 = 10 kΩ',
      'R_C = 4.7 kΩ',
      'R_E = 1 kΩ',
      'V_BE = 0.7 V',
      'beta = 100',
      note('Replace the divider by its Thévenin equivalent', 'Înlocuiți divizorul cu echivalentul său Thévenin'),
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
    title: ['Power dissipation and rating', 'Puterea disipată și puterea nominală'],
    summary: ['P = I²·R, and whether a resistor rating has enough margin.', 'P = I²·R și dacă puterea nominală a rezistorului are destulă rezervă.'],
    keywords: 'power putere dissipation disipata rating nominala heat caldura resistor rezistor',
    lines: [
      'I = 20 mA',
      'R = 330 Ω',
      steps('P = I^2 * R'),
      note('A common rule: the rating should be at least twice the power (margin of 2 or more)', 'O regulă des folosită: puterea nominală să fie cel puțin dublul puterii disipate (rezervă de cel puțin 2)'),
      'margin_quarter = 0.25 W / P  # under 2: a 0.25 W resistor is too small',
      'margin_half = 0.5 W / P  # a 0.5 W resistor is enough',
    ],
  },
  {
    id: 'battery',
    category: 'power',
    title: ['Battery life', 'Durata de funcționare a bateriei'],
    summary: ['Hours of operation from the capacity and the average current.', 'Orele de funcționare din capacitate și curentul mediu.'],
    keywords: 'battery baterie acumulator capacity capacitate life durata mah',
    lines: [
      'capacity = 2000 mA*h',
      'I_avg = 50 mA',
      steps('t_life = capacity / I_avg to h'),
      note('With only 80 % of the capacity usable', 'Cu doar 80 % din capacitate utilizabilă'),
      't_life * 0.8',
    ],
  },
  {
    id: 'decibel',
    category: 'misc',
    title: ['Decibels', 'Decibeli'],
    summary: ['Voltage and power ratios in dB, and back.', 'Rapoarte de tensiune și de putere în dB și invers.'],
    keywords: 'decibel db gain amplificare ratio raport log',
    lines: [
      note('Voltage ratio: 20·log10(V2/V1); power ratio: 10·log10(P2/P1)', 'Raport de tensiuni: 20·log10(V2/V1); raport de puteri: 10·log10(P2/P1)'),
      '20 * log10(10)',
      '10 * log10(2)',
      note('From dB back to a voltage ratio: 10^(dB/20)', 'Din dB înapoi la un raport de tensiuni: 10^(dB/20)'),
      '10^(-3 / 20)',
    ],
  },
];

export function entryText(e: LibraryEntry, lang: Lang): { title: string; summary: string; category: string } {
  const k = lang === 'ro' ? 1 : 0;
  return { title: e.title[k], summary: e.summary[k], category: CATEGORY_NAMES[e.category][k] };
}

/** The lines of an entry in a language, with which ones show their steps. */
export function entryLines(e: LibraryEntry, lang: Lang): { lines: string[]; steps: boolean[] } {
  const k = lang === 'ro' ? 1 : 0;
  const items = e.lines.map((l) => (typeof l === 'string' ? { text: l, steps: false } : Array.isArray(l) ? { text: l[k], steps: false } : l));
  return { lines: items.map((i) => i.text), steps: items.map((i) => i.steps) };
}

/** Lower case without diacritics: "Rezistență" and "rezistenta" match. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Entries matching every word of the query (in either language: a student
 * may search in English with the page in Romanian), best matches first: a
 * word in the title counts more than one in the keywords or the formulas.
 */
export function searchLibrary(query: string, lang: Lang): LibraryEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return LIBRARY;
  const k = lang === 'ro' ? 1 : 0;
  const scored = LIBRARY.map((e, index) => {
    const title = fold(e.title[k]);
    const other = fold(e.title[1 - k]);
    const rest = fold([e.summary[0], e.summary[1], e.keywords, CATEGORY_NAMES[e.category].join(' '), ...entryLines(e, lang).lines].join(' '));
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += 3;
      else if (other.includes(w)) score += 2;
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
