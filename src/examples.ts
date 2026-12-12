// Example notebooks. Notes come in English and Romanian; formulas are the same
// in both. Every value here is checked against a hand calculation in
// tests/examples.test.ts.

import type { NotebookDoc } from './doc';
import { DEFAULT_SETTINGS } from './engine';

export type Lang = 'en' | 'ro';

/** A line: a formula (same in both languages), or a note given as [English, Romanian]. */
type ExampleLine = string | [string, string] | { text: string; steps?: boolean; csv?: string };

export interface Example {
  id: string;
  title: [string, string];
  lines: ExampleLine[];
  /** Significant figures, if not the default. */
  sigFigs?: number;
}

const note = (en: string, ro: string): [string, string] => [`# ${en}`, `# ${ro}`];
const steps = (text: string) => ({ text, steps: true });

const RC_MEASUREMENTS = ['t [s],V [V]', '0,0.02', '0.25,2.06', '0.5,3.25', '0.75,3.99', '1.0,4.40', '1.5,4.79', '2.0,4.92'].join('\n');

export const EXAMPLES: Example[] = [
  {
    id: 'tour',
    title: ['Quick tour', 'Tur rapid'],
    lines: [
      note("Ohm's law (press Steps to see the numbers plugged in)", 'Legea lui Ohm (apăsați Pași ca să vedeți valorile înlocuite)'),
      'V_in = 12 V',
      'R_1 = 4.7 kΩ',
      steps('I = V_in / R_1'),
      'P = V_in * I',
      '',
      note('A function, a range and a table', 'O funcție, un interval și un tabel'),
      'C_1 = 100 µF',
      'tau = R_1 * C_1',
      'V_C(t) = V_in * (1 - exp(-t / tau))',
      't = 0 s:0.5 s:2.5 s',
      'table(t, V_C(t))',
      '',
      note('Plot a formula over a range (point at it to read values)', 'Graficul unei formule pe un interval (indicați-l ca să citiți valori)'),
      'plot V_C(t), V_in for t = 0 to 2.5 s',
      '',
      note('Constants have units; solve numerically', 'Constantele au unități; rezolvare numerică'),
      'E = 2 kg * c^2',
      'solve V_C(t_x) = 10 V for t_x',
      '',
      note('Mistakes show up on their line', 'Greșelile apar pe linia lor'),
      'V_in + I',
    ],
  },
  {
    id: 'divider',
    title: ['Voltage divider', 'Divizor de tensiune'],
    lines: [
      note('Unloaded divider: V_out = V_in · R_2 / (R_1 + R_2)', 'Divizor fără sarcină: V_out = V_in · R_2 / (R_1 + R_2)'),
      'V_in = 12 V',
      'R_1 = 10 kΩ',
      'R_2 = 4.7 kΩ',
      steps('V_out = V_in * R_2 / (R_1 + R_2)'),
      steps('I = V_in / (R_1 + R_2)'),
      'P_1 = I^2 * R_1',
      'P_2 = I^2 * R_2',
      '',
      note('With a load R_L in parallel with R_2', 'Cu o sarcină R_L în paralel cu R_2'),
      'R_L = 10 kΩ',
      'par(a, b) = a * b / (a + b)',
      steps('R_p = par(R_2, R_L)'),
      steps('V_L = V_in * R_p / (R_1 + R_p)'),
      'drop = (V_out - V_L) / V_out * 100 # percent',
      '',
      note('Output voltage against load resistance', 'Tensiunea de ieșire în funcție de rezistența de sarcină'),
      'V_load(R) = V_in * par(R_2, R) / (R_1 + par(R_2, R))',
      'plot V_load(R), V_out for R = 1 kΩ to 100 kΩ',
      '',
      note('Choose R_2 for a 5 V output (numerical solve)', 'Alegeți R_2 pentru o ieșire de 5 V (rezolvare numerică)'),
      'solve V_in * R_x / (R_1 + R_x) = 5 V for R_x near 5 kΩ',
    ],
  },
  {
    id: 'rc',
    title: ['RC circuit', 'Circuit RC'],
    lines: [
      note('Charging a capacitor through a resistor from a step of V_s', 'Încărcarea unui condensator printr-un rezistor, de la o treaptă V_s'),
      'V_s = 5 V',
      'R = 10 kΩ',
      'C = 47 µF',
      steps('tau = R * C'),
      'V_C(t) = V_s * (1 - exp(-t / tau))',
      'I_C(t) = V_s / R * exp(-t / tau)',
      steps('V_C(tau)'),
      'V_C(5 * tau)',
      '',
      note('Time to reach 90 % of V_s: t = τ·ln(10)', 'Timpul până la 90 % din V_s: t = τ·ln(10)'),
      steps('t_90 = tau * ln(10)'),
      'solve V_C(t_s) = 0.9 * V_s for t_s',
      '',
      note('Stored energy and cut-off frequency', 'Energia stocată și frecvența de tăiere'),
      steps('E = 0.5 * C * V_s^2'),
      steps('f_c = 1 / (2 * pi * R * C)'),
      '',
      note('Voltage and current over 5 τ', 'Tensiunea și curentul pe 5 τ'),
      'plot V_C(t) for t = 0 to 2.5 s',
      'plot I_C(t) for t = 0 to 2.5 s',
      '',
      note('Measured charging curve against the model', 'Curba de încărcare măsurată, comparată cu modelul'),
      { text: 'meas = csv', csv: RC_MEASUREMENTS },
      'plot V_C(t), meas.V vs meas.t for t = 0 to 2.5 s',
    ],
  },
  {
    id: 'ac',
    title: ['AC circuit with phasors', 'Circuit de curent alternativ cu fazori'],
    lines: [
      note('Series RLC circuit driven by a sine source, with phasors', 'Circuit RLC serie alimentat de o sursă sinusoidală, cu fazori'),
      'V_s = 10∠0° V',
      'f = 1 kHz',
      'R = 100 Ω',
      'L = 10 mH',
      'C = 1 µF',
      '',
      note('Impedances: Z_L = jωL, Z_C = 1/(jωC), with ω = 2πf', 'Impedanțe: Z_L = jωL, Z_C = 1/(jωC), cu ω = 2πf'),
      steps('Z_L = ZL(L, f)'),
      steps('Z_C = ZC(C, f)'),
      steps('Z = R + Z_L + Z_C'),
      'Z to polar',
      '',
      note('Current and voltages', 'Curentul și tensiunile'),
      steps('I = V_s / Z'),
      'I to polar',
      'V_R = I * R',
      'V_C = I * Z_C',
      'abs(V_C)  # more than the 10 V of the source',
      '',
      note('Power and resonance', 'Puterea și rezonanța'),
      steps('P = abs(I)^2 * R'),
      'S = V_s * conj(I)',
      steps('f_0 = 1 / (2 * pi * sqrt(L * C))'),
      '',
      note('Current amplitude over frequency: the peak is at f_0', 'Amplitudinea curentului în funcție de frecvență: vârful este la f_0'),
      'I_m(f) = abs(V_s / (R + ZL(L, f) + ZC(C, f)))',
      'plot I_m(f) for f = 200 Hz to 5 kHz',
    ],
  },
  {
    id: 'uncertainty',
    title: ['Measurement uncertainty', 'Incertitudinea măsurărilor'],
    lines: [
      note(
        'Resistance from a voltmeter and an ammeter reading. ± is the standard uncertainty of each reading',
        'Rezistența din citirea unui voltmetru și a unui ampermetru. ± este incertitudinea standard a fiecărei citiri',
      ),
      'V = 5.02 ± 0.03 V',
      'I = 1.07 ± 0.01 mA',
      steps('R = V / I'),
      steps('P = V * I'),
      '',
      note('A voltage divider made of two measured resistors', 'Un divizor de tensiune din două rezistoare măsurate'),
      'V_in = 12.00 ± 0.02 V',
      'R1 = 9.98 ± 0.05 kΩ',
      'R2 = 4.71 ± 0.03 kΩ',
      steps('V_out = V_in * R2 / (R1 + R2)'),
      note('The same result by simulation, as a check', 'Același rezultat prin simulare, ca verificare'),
      'V_out with monte carlo',
      '',
      note(
        'An uncertainty in percent. A ±5 % tolerance band is not a standard uncertainty: for a uniform spread, u = 5 %/√3 = 2.9 %',
        'O incertitudine în procente. O toleranță de ±5 % nu este o incertitudine standard: pentru o împrăștiere uniformă, u = 5 %/√3 = 2,9 %',
      ),
      'R_t = 10 kΩ ± 2.9 %',
    ],
  },
  {
    id: 'mesh',
    title: ['Mesh and nodal analysis', 'Analiza pe ochiuri și pe noduri'],
    lines: [
      note(
        'Two meshes: a 10 V source with R1 in the left mesh, R2 in the right mesh, R3 shared by both',
        'Două ochiuri: o sursă de 10 V cu R1 în ochiul din stânga, R2 în cel din dreapta, R3 comun',
      ),
      'V_1 = 10 V',
      'R_1 = 1 kΩ',
      'R_2 = 2 kΩ',
      'R_3 = 3 kΩ',
      note(
        'Kirchhoff\'s voltage law around each mesh (mesh currents clockwise)',
        'Legea a doua a lui Kirchhoff pe fiecare ochi (curenții de ochi în sens orar)',
      ),
      'solve I_1*R_1 + (I_1 - I_2)*R_3 = V_1, (I_2 - I_1)*R_3 + I_2*R_2 = 0 for I_1, I_2',
      steps('I_R3 = I_1 - I_2'),
      steps('P_R3 = I_R3^2 * R_3'),
      '',
      note(
        'The same idea in matrix form: node voltages from the conductance matrix, G·V = I',
        'Aceeași idee sub formă de matrice: tensiunile nodurilor din matricea conductanțelor, G·V = I',
      ),
      'G = [3 mS, -1 mS; -1 mS, 2 mS]',
      'I = [10 mA, 0 mA]',
      'V = linsolve(G, I)',
      'det(G)',
      'inv(G)',
      note('Check: G·V gives the source currents back', 'Verificare: G·V redă curenții surselor'),
      'G * V',
    ],
  },
  {
    id: 'power',
    title: ['Resistor power rating', 'Puterea nominală a rezistoarelor'],
    lines: [
      note('Power in a resistor: P = V²/R = I²·R', 'Puterea într-un rezistor: P = V²/R = I²·R'),
      'V = 24 V',
      'R = 1 kΩ',
      steps('P = V^2 / R'),
      note('Use a rating at least twice the dissipated power', 'Folosiți o putere nominală de cel puțin două ori puterea disipată'),
      'P_min = 2 * P',
      note('Standard ratings 0.25 W, 0.5 W, 1 W, 2 W: the next one up is 2 W', 'Valori standard 0,25 W, 0,5 W, 1 W, 2 W: următoarea este 2 W'),
      'P_rated = 2 W',
      'load = P / P_rated * 100 # percent of rating',
      '',
      note('Series resistor for an LED', 'Rezistor serie pentru un LED'),
      'V_supply = 5 V',
      'V_f = 2 V',
      'I_LED = 20 mA',
      steps('R_s = (V_supply - V_f) / I_LED'),
      steps('P_s = I_LED^2 * R_s'),
      '',
      note('Largest voltage a 0.25 W, 470 Ω resistor can take', 'Tensiunea maximă pentru un rezistor de 0,25 W și 470 Ω'),
      steps('V_max = sqrt(0.25 W * 470 Ω)'),
      steps('I_max = sqrt(0.25 W / 470 Ω)'),
      '',
      note('Power against voltage for R = 1 kΩ', 'Puterea în funcție de tensiune pentru R = 1 kΩ'),
      'plot v^2 / R, P_rated for v = 0 to 50 V',
    ],
  },
  {
    id: 'beam',
    title: ['Beam deflection', 'Săgeata unei grinzi'],
    lines: [
      note('Simply supported steel beam, point load F at mid-span', 'Grindă de oțel simplu rezemată, forță F la mijlocul deschiderii'),
      'F = 10 kN',
      'L = 3 m',
      'E = 200 GPa',
      note('Rectangular section b × h (h vertical)', 'Secțiune dreptunghiulară b × h (h pe verticală)'),
      'b = 50 mm',
      'h = 100 mm',
      steps('I = b * h^3 / 12'),
      '',
      note('Largest deflection, at mid-span: δ = F·L³ / (48·E·I)', 'Săgeata maximă, la mijloc: δ = F·L³ / (48·E·I)'),
      steps('delta = F * L^3 / (48 * E * I) to mm'),
      note('Largest bending moment and stress: M = F·L/4, σ = M·(h/2)/I', 'Momentul încovoietor și tensiunea maximă: M = F·L/4, σ = M·(h/2)/I'),
      steps('M = F * L / 4 to kN*m'),
      steps('sigma = M * (h / 2) / I'),
      note('Common limit: deflection at most L/360', 'Limită uzuală: săgeata cel mult L/360'),
      'delta_max = L / 360 to mm',
      '',
      note('Deflected shape, for 0 ≤ x ≤ L/2 (symmetric)', 'Forma deformată, pentru 0 ≤ x ≤ L/2 (simetrică)'),
      'y(x) = F * x * (3 * L^2 - 4 * x^2) / (48 * E * I)',
      'plot y(x) for x = 0 to 1.5 m',
    ],
  },
  {
    id: 'units',
    title: ['Unit conversion cheat sheet', 'Fișă de conversii de unități'],
    sigFigs: 5,
    lines: [
      note('Length, area, volume', 'Lungime, arie, volum'),
      '1 in to mm',
      '1 ft to m',
      '1 mi to km',
      '1 ft^2 to m^2',
      '1 gal to L',
      '',
      note('Mass, force, pressure', 'Masă, forță, presiune'),
      '1 lb to kg',
      '1 lbf to N',
      '1 psi to kPa',
      '1 bar to psi',
      '1 atm to kPa',
      '',
      note('Energy and power', 'Energie și putere'),
      '1 kWh to MJ',
      '1 BTU to J',
      '1 hp to W',
      '1 Wh to J',
      '',
      note('Speed, angle, temperature', 'Viteză, unghi, temperatură'),
      '100 km/h to m/s',
      '60 mi/h to km/h',
      '1 rad to deg',
      '100 °C to °F',
      '0 °C to K',
      '-40 °F to °C',
    ],
  },
];

export function exampleTitle(ex: Example, lang: Lang): string {
  return ex.title[lang === 'ro' ? 1 : 0];
}

/** An example as a notebook document in the given language. */
export function exampleDoc(id: string, lang: Lang): NotebookDoc {
  const ex = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
  const k = lang === 'ro' ? 1 : 0;
  const items = ex.lines.map((l) => (typeof l === 'string' ? { text: l } : Array.isArray(l) ? { text: l[k] } : l));
  return {
    title: exampleTitle(ex, lang),
    author: '',
    date: '',
    settings: { ...DEFAULT_SETTINGS, ...(ex.sigFigs ? { sigFigs: ex.sigFigs } : {}) },
    lines: items.map((i) => i.text),
    steps: items.map((i) => ('steps' in i && i.steps) || false),
    data: items.map((i) => ('csv' in i && i.csv) || null),
  };
}
