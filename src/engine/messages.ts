// Every message the calculation engine shows to a person, in English and
// Romanian. The engine picks the set with setMessageLanguage() at the start of
// evaluateNotebook(); everything else (and every test that does not ask for a
// language) uses English.
//
// Keywords that are typed in a line (to, solve, plot, for, near, vs, table)
// stay English in both languages, because that is what the person types.

export type MessageLang = 'en' | 'ro';

const en = {
  // kinds of quantity ("a voltage (5 V)")
  plainNumber: 'a plain number',
  complexNumber: 'a complex number',
  vectorOf: (n: number) => `a vector of ${n} value${n === 1 ? '' : 's'}`,
  matrixOf: (r: number, c: number) => `a ${r}×${c} matrix`,
  kind: (name: string) => `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`,
  quantityIn: (unit: string) => `a quantity in ${unit}`,
  unitless: 'unitless',
  and: 'and',

  // results and arguments
  thisCalculation: 'This calculation',
  noRealResult: (what: string) => `${what} has no real-number result.`,
  needsReal: (v: string) => `This needs a real number, but ${v} is complex. Use abs(), arg(), re() or im() to get a real number from it.`,
  sqrtNegative: (x: string) => ` For the imaginary root, write j*sqrt(${x}).`,
  complexPowerUnit: (d: string) => `A complex power needs a plain-number base, but the base is ${d}.`,
  parallelInfinite: 'parallel() gives an infinite result: the parts cancel out (an ideal L and C at resonance).',
  zlArgs: 'ZL(L, f) needs an inductance L and a frequency f (in Hz, or ω in rad/s), for example ZL(10 mH, 1 kHz).',
  zcArgs: 'ZC(C, f) needs a capacitance C and a frequency f (in Hz, or ω in rad/s), for example ZC(100 nF, 1 kHz).',
  solvedNumerically: 'solved numerically',
  matrixSquare: (fn: string, r: number, c: number) => `${fn}() needs a square matrix, but got a ${r}×${c} matrix.`,
  matrixUnits: (fn: string) =>
    `${fn}(): the units in this matrix don't fit together. Each entry's unit must be (its row's unit) × (its column's unit), as in a system of equations where every equation adds like terms.`,
  matrixSingular: (fn: string) => `${fn}(): the matrix is singular (its rows depend on each other), so there is no single answer.`,
  linsolveLength: (n: number, m: number) => `linsolve(A, b) needs b to have as many values as A has rows (${n}), but it has ${m}.`,
  linsolveUnits: 'linsolve(A, b): the units of b don\'t fit A. Each bᵢ must be the same kind of quantity as the terms in row i of A·x.',
  matrixShapes: (op: 'add' | 'subtract' | 'multiply', a: string, b: string) => `Can't ${op} ${a} and ${b}: their sizes don't fit.`,
  matrixDivide: 'Dividing by a matrix is not defined. Use inv(A), or linsolve(A, b) to solve A·x = b.',
  matrixPower: 'A matrix can only be raised to a whole-number power (A^2, A^-1).',
  needsMatrix: (fn: string, d: string) => `${fn}() needs a matrix, like [1, 2; 3, 4], but got ${d}.`,
  identitySize: 'identity(n) needs a whole number n from 1 to 50.',
  matrixRows: 'Every row of a matrix needs the same number of values.',
  matrixIndex: (r: number, c: number) => `Write A[row, column], with a row from 1 to ${r} and a column from 1 to ${c}.`,
  sysCount: (eqs: number, unknowns: number) =>
    `A system needs as many equations as unknowns, but there ${eqs === 1 ? 'is 1 equation' : `are ${eqs} equations`} and ${unknowns} unknowns.`,
  sysUnits: (names: string) =>
    `Couldn't work out the units of ${names}. Give a starting value for each with near, for example: near 1 mA, 1 V.`,
  sysGuesses: (n: number) => `Give one starting value per unknown after near (${n} values, separated by commas).`,
  sysNonlinear: (names: string) =>
    `These equations are not linear in ${names}, so they can't be solved as a system. Solve them one at a time with solve ... for x.`,
  sysSides: (i: number, a: string, b: string) =>
    `In equation ${i}, the left side is ${a} but the right side is ${b}. Check the units, or give starting values with near.`,
  sysSingular: 'These equations have no single solution: some of them depend on the others (or contradict them).',
  formVariable: (fn: string) =>
    `${fn}() needs the name of its variable as the second argument, as in integral(V(t), t, 0 s, 1 ms).`,
  formArity: (usage: string) => `Write ${usage}.`,
  formAt: (fn: string, x: string, at: string, msg: string) => `${fn}(): at ${x} = ${at}: ${msg}`,
  formSingle: (fn: string) => `${fn}(): the formula must give a single value for each value of the variable.`,
  formKinds: (fn: string) => `${fn}(): the formula gives different kinds of quantity at different points.`,
  formNotFinite: (fn: string) => `${fn}(): the formula has no finite value here (it may go to infinity).`,
  integralNoConverge: (fn: string) =>
    `${fn}(): the result did not settle. The formula may go to infinity inside the interval, or change too fast; try splitting the interval.`,
  seriesBounds: (fn: string) => `${fn}(f, k, first, last) needs whole numbers for first and last.`,
  seriesTooLong: (fn: string) => `${fn}(): at most a million terms.`,
  stdTwo: 'std() needs at least two values.',
  interpTwo: 'This needs at least two points.',
  interpOrder: 'interp(xs, ys, x): the xs must increase (or decrease) steadily, with no value twice.',
  interpOutside: (x: string, a: string, b: string) => `interp(): ${x} is outside the table (${a} to ${b}); values outside it are not guessed.`,
  pmVector: '± works on single values, not on vectors.',
  pmKinds: (v: string, u: string) => `The uncertainty must be the same kind of quantity as the value, but got ${v} ± ${u}.`,
  pmOne: 'Use one ± at a time; put brackets around each value with its uncertainty: (a ± b) * (c ± d).',
  pmMissing: 'Write a value on both sides of ±, for example 4.70 ± 0.05 kΩ or R ± 5 %.',
  uncVector: 'uncertainty not shown for vectors',
  uncComplex: 'uncertainty not shown for complex values',
  uncFailed: 'The uncertainty could not be propagated: the formula has no value just next to this result.',
  mcFailed: (n: number, total: number) =>
    `${n} of the ${total} Monte Carlo draws could not be calculated: within the uncertainty the formula has no value (for example the square root of a negative number).`,
  mcNote: (n: number, low: string, high: string) => `Monte Carlo, ${n} draws; 95 % between ${low} and ${high}`,
  phasorSyntax: 'Write a phasor as magnitude∠angle, with the angle\'s unit: 5∠30° V or 2∠-0.5 rad A. For values held in variables, use polar(magnitude, angle).',
  infinite: (what: string) => `${what} gives an infinite result.`,
  needsSingle: (fn: string, kind: string) => `${fn}() needs a single value here, not ${kind}.`,
  needsPlain: (fn: string, d: string) => `${fn}() needs a plain number, but got ${d}.`,
  needsAngle: (fn: string, d: string) => `${fn}() needs an angle (like 30°) or a plain number, but got ${d}.`,
  needsSameKind: (fn: string, a: string, b: string) => `${fn}() needs values of the same kind, but got ${a} and ${b}.`,
  arity: (fn: string, n: number, got: number) => `${fn}() takes ${n} value${n === 1 ? '' : 's'}, but got ${got}.`,
  atLeastOne: (fn: string) => `${fn}() needs at least one value.`,
  needsVector: (fn: string, d: string) => `${fn}() needs a vector, like [1, 2, 3], but got ${d}.`,
  dotLengths: (a: number, b: number) => `dot() needs two vectors of the same length (got ${a} and ${b}).`,
  cross3: 'cross() needs two vectors with 3 values each.',
  fnCantUse: (fn: string, ds: string[]) => `${fn}() can't use ${ds.join(', ')}.`,

  // arithmetic
  cantAdd: (a: string, b: string) => `Can't add ${a} and ${b}: they are different kinds of quantity.`,
  cantSubtract: (b: string, a: string) => `Can't subtract ${b} from ${a}: they are different kinds of quantity.`,
  forgotUnit: (x: string) => ` Did you forget a unit on ${x}?`,
  divisionByZero: 'Division by zero.',
  powerPlain: (d: string) => `The power in x^y must be a plain number, but got ${d}.`,
  operatorUnsupported: (op: string) => `The operator "${op}" isn't supported yet.`,
  cantUseOperator: (op: string, ds: string[]) => `Can't use "${op}" with ${ds.join(' and ')}.`,
  vectorLengths: (a: number, b: number) => `Can't combine vectors of different lengths (${a} and ${b}).`,

  // names
  isTable: (name: string, first: string, cols: string) =>
    `${name} is a table of data. Use one column, like ${name}.${first} (columns: ${cols}).`,
  failedAbove: (name: string, line: number) => `${name} has no value because line ${line} has an error.`,
  definedBelow: (name: string, line: number) => `${name} is defined further down (line ${line}). Move that line above this one.`,
  isFunction: (name: string) => `${name} is a function; use it like ${name}(x).`,
  undefinedUnit: (name: string, unit: string) =>
    `${name} is not defined. To mean the unit ${unit}, put a number before it, like 1 ${unit}.`,
  undefinedName: (name: string) => `${name} is not defined. Define it on a line above, like ${name} = 10.`,
  inFunction: (sig: string, msg: string) => `In ${sig}: ${msg}`,
  varNotFunction: (name: string) => `${name} is a variable, not a function. Use * to multiply: ${name} * (...)`,
  fnFailedAbove: (name: string, line: number) => `${name}() can't be used because line ${line} has an error.`,
  fnDefinedBelow: (name: string, line: number) =>
    `${name}() is defined further down (line ${line}). Move that line above this one.`,
  noFunction: (name: string) => `There is no function called ${name}().`,
  didYouMean: (name: string) => ` Did you mean ${name}?`,
  imaginaryI: () =>
    'Use j for the imaginary unit (electronics convention), as in 3 + 4j. i is left free for currents: to use it as a variable, define it on a line above, like i = 2 mA.',
  builtinName: (name: string, what: 'function' | 'parameter' | 'variable' | 'table') =>
    `"${name}" is a built-in name. Pick another ${what} name.`,
  noDoubleUnderscore: 'Names cannot start with "__".',
  nothingAfterFunction: (name: string) => `Nothing after "=". Write a formula, like ${name}(x) = x^2.`,
  duplicateParameter: 'Each parameter name may appear only once.',
  notParameter: (s: string, sig: string) => `${s} is not defined. Add it as a parameter, ${sig}, or define it above.`,
  callsItself: (name: string) => `${name} cannot call itself.`,
  nothingAfterVariable: (name: string) => `Nothing after "=". Write a value, like ${name} = 4.7 kΩ.`,

  // vectors, ranges, tables
  rangeStepZero: 'The step of a range cannot be zero.',
  rangeEmpty: 'This range is empty: check the start, step and end.',
  rangeTooBig: (count: number, max: number) => `This range has ${count} values; the limit is ${max}.`,
  notATable: (name: string) => `Only a data table has columns (name.column), and ${name || 'this'} is not one.`,
  noColumn: (name: string, col: string, cols: string) => `${name} has no column ${col}. Its columns are: ${cols}.`,
  onlyNumbers: 'Only numbers can be used here.',
  tableWholeLine: 'table() must be the whole line, like table(R, I).',
  nestedVectors: 'Each entry of a matrix must be a single value, not a list.',
  emptyVector: 'A vector needs at least one value.',
  indexNotVector: (d: string) => `Only vectors can be indexed with [ ], but this is ${d}.`,
  oneIndex: 'Use one index, like v[2].',
  wholeIndex: 'An index must be a whole number, like v[2].',
  indexOutside: (i: number, n: number) => `Index ${i} is outside the vector (it has ${n} values, numbered from 1).`,
  listColumns: 'List the columns, like table(R, I, P).',
  columnLengths: (a: number, b: number) => `All columns need the same number of values (found ${a} and ${b}).`,

  // reading a line
  oneEquals: 'Only one "=" is allowed per line, with a name on its left (like R1 = 4.7 kΩ).',
  noComparisons: 'Comparisons and conditions are not supported yet.',
  expressionUnsupported: "This kind of expression isn't supported yet.",
  nothingBeforeTo: 'There is nothing to calculate before "to".',
  nothingToCalculate: 'Nothing to calculate.',
  endsEarly: 'The line ends too early. Is something missing after an operator?',
  missingClose: 'A closing bracket ")" is missing.',
  extraClose: 'There is a ")" without a matching "(".',
  squareMismatch: 'Square brackets [ ] do not match.',
  valueMissing: 'A value is missing, for example two operators in a row.',
  unreadable: "I couldn't read this line. Check for typos or missing operators.",
  internal: 'Something went wrong while calculating this line.',

  // units
  unknownUnit: (t: string) => `"${t}" is not a unit I know.`,
  convertNoUnit: (d: string, u: string) => `Can't convert ${d} to ${u}: the number has no unit.`,
  convertKind: (d: string, u: string, k: string) => `Can't convert ${d} to ${u}, which is ${k}.`,

  // plots and fits
  axisMix: (a: string, b: string, axis: 'x' | 'y') =>
    `Can't put ${a} and ${b} on the same ${axis} axis: they are different kinds of quantity.`,
  plotWhat: 'Say what to plot, like: plot sin(x) for x = 0 to 6.',
  plotRange: 'Write the range as "for x = start to end", like: plot x^2 for x = 0 to 5.',
  missingCurve: 'A curve is missing between two commas.',
  tooManyCurves: (n: number) => `At most ${n} curves fit on one plot.`,
  vsOnce: (p: string) => `Use "vs" once per curve: ${p}`,
  plotAgainst: 'Say what to plot against: "plot y vs x" for data, or "plot f(x) for x = 0 to 10" for a formula.',
  rangeEndOne: (end: 'start' | 'end', d: string) => `The ${end} of the range must be one value, but it is ${d}.`,
  rangeKinds: (name: string, a: string, b: string) =>
    `The range for ${name} starts with ${a} but ends with ${b}; they must be the same kind of quantity.`,
  rangeSame: (name: string) => `The range for ${name} starts and ends at the same value.`,
  seriesLength: (label: string, n: number, m: number) => `${label} has ${n} values but its x has ${m}.`,
  vectorPerPoint: (text: string) => `${text} gives a vector at each point; plot one value per point.`,
  againstList: (x: string, d: string) =>
    `To plot against ${x} it must be a list of values (a vector or a table column), but it is ${d}.`,
  cantFit: (label: string, msg: string) => `Can't fit ${label}: ${msg}`,
  fitCount: (a: number, b: number) => `A fit needs the same number of x and y values (got ${a} and ${b}).`,
  fitTwoPoints: 'A straight-line fit needs at least 2 points.',
  fitToLab: 'Calc fits a plain straight line only. For fits to measurements with error bars or weights, use Lab (lab.tefitzco.com): import the same CSV there.',
  fitDistinctX: 'A straight-line fit needs at least two different x values.',
  fitMix: (axis: 'x' | 'y', a: string, b: string) => `The ${axis} values mix ${a} and ${b}.`,

  // solve
  oneEquation: 'Write one equation with a single "=", like: solve x^2 = 2 for x',
  solveVector: 'solve works with single values, not vectors.',
  bothSides: 'Both sides of the equation need something, like: solve x^2 = 2 for x',
  notInEquation: (u: string) => `${u} does not appear in the equation.`,
  nonzeroGuess: 'Use a starting guess that is not zero.',
  solveUnit: (u: string, eq: string) =>
    `I couldn't work out the unit of ${u}. Add a starting guess with a unit, like: solve ${eq} for ${u} near 1 V`,
  guessSides: (u: string, a: string, b: string) =>
    `With ${u} like the guess, the two sides are ${a} and ${b}. Check the unit of the guess.`,
  noSolutionNear: (u: string) => `No solution found for ${u} near that guess. Try a different starting guess.`,
  noSolution: (u: string, eq: string) => `No solution found for ${u}. Try giving a starting guess: solve ${eq} for ${u} near ...`,

  // CSV data
  csvNoData: 'There is no data yet. Paste CSV text or open a .csv file.',
  csvTooManyColumns: (n: number, max: number) => `The data has ${n} columns; the limit is ${max}.`,
  csvHeaderOnly: 'There is a header row but no data rows under it.',
  csvTooManyRows: (n: number, max: number) => `The data has ${n} rows; the limit is ${max}.`,
  csvHeaderUnit: (u: string, k: number) => `The unit "${u}" in the header of column ${k} is not a unit I know.`,
  csvRowWidth: (r: number, n: number, w: number) => `Row ${r} has ${n} values but the first row has ${w}.`,
  csvWhere: (r: number, col: string) => `row ${r}, column ${col}`,
  csvEmptyCell: (where: string) => `The cell in ${where} is empty.`,
  csvNotNumber: (cell: string, where: string) => `"${cell}" in ${where} is not a number.`,
  csvDoubleUnit: (where: string) => `The cell in ${where} has its own unit, but the header already gives one.`,
  csvColumnMix: (name: string, a: string, b: string) => `Column ${name} mixes ${a} and ${b}.`,
};

export type Messages = typeof en;

/** "o valoare", "2 valori", "20 de valori", "101 valori" (Romanian puts "de" after 20–99 and round hundreds). */
export function roCount(n: number, one: string, many: string): string {
  if (n === 1) return one;
  const r = Math.abs(n) % 100;
  const de = Number.isInteger(n) && Math.abs(n) >= 20 && (r === 0 || r >= 20);
  return `${n}${de ? ' de' : ''} ${many}`;
}
const values = (n: number) => roCount(n, 'o valoare', 'valori');

/** Kinds of quantity, with the Romanian indefinite article. */
const RO_KINDS: Record<string, string> = {
  length: 'o lungime',
  mass: 'o masă',
  time: 'un timp',
  current: 'un curent',
  temperature: 'o temperatură',
  'luminous intensity': 'o intensitate luminoasă',
  'amount of substance': 'o cantitate de substanță',
  angle: 'un unghi',
  area: 'o arie',
  volume: 'un volum',
  speed: 'o viteză',
  acceleration: 'o accelerație',
  frequency: 'o frecvență',
  'angular speed': 'o viteză unghiulară',
  force: 'o forță',
  pressure: 'o presiune',
  energy: 'o energie',
  power: 'o putere',
  density: 'o densitate',
  momentum: 'un impuls',
  charge: 'o sarcină electrică',
  voltage: 'o tensiune',
  resistance: 'o rezistență',
  conductance: 'o conductanță',
  capacitance: 'o capacitate',
  inductance: 'o inductanță',
  'magnetic flux': 'un flux magnetic',
  'magnetic flux density': 'o inducție magnetică',
  resistivity: 'o rezistivitate',
  conductivity: 'o conductivitate',
  permittivity: 'o permitivitate',
  permeability: 'o permeabilitate',
  'electric field': 'un câmp electric',
  'magnetic field strength': 'o intensitate a câmpului magnetic',
  'current density': 'o densitate de curent',
  'heat capacity': 'o capacitate termică',
  'specific heat': 'o căldură specifică',
  'thermal conductivity': 'o conductivitate termică',
  'heat flux': 'o densitate de flux termic',
  'dynamic viscosity': 'o vâscozitate dinamică',
  'kinematic viscosity': 'o vâscozitate cinematică',
  'volume flow rate': 'un debit volumic',
  'mass flow rate': 'un debit masic',
};

const RO_NAME_KIND = { function: 'funcție', parameter: 'parametru', variable: 'variabilă', table: 'tabel' } as const;
const DIFFERENT = 'sunt mărimi de feluri diferite';

const ro: Messages = {
  plainNumber: 'un număr fără unitate',
  complexNumber: 'un număr complex',
  vectorOf: (n) => `un vector cu ${values(n)}`,
  matrixOf: (r, c) => `o matrice ${r}×${c}`,
  kind: (name) => RO_KINDS[name] ?? `o mărime (${name})`,
  quantityIn: (unit) => `o mărime în ${unit}`,
  unitless: 'fără unitate',
  and: 'și',

  thisCalculation: 'Acest calcul',
  noRealResult: (what) => `${what} nu are un rezultat real.`,
  needsReal: (v) => `Aici este nevoie de un număr real, dar ${v} este complex. Folosiți abs(), arg(), re() sau im() pentru a obține un număr real din el.`,
  sqrtNegative: (x) => ` Pentru rădăcina imaginară, scrieți j*sqrt(${x}).`,
  complexPowerUnit: (d) => `O putere complexă cere ca baza să fie un număr fără unitate, dar baza este ${d}.`,
  parallelInfinite: 'parallel() dă un rezultat infinit: componentele se anulează (o bobină și un condensator ideali la rezonanță).',
  zlArgs: 'ZL(L, f) are nevoie de o inductanță L și de o frecvență f (în Hz, sau ω în rad/s), de exemplu ZL(10 mH, 1 kHz).',
  zcArgs: 'ZC(C, f) are nevoie de o capacitate C și de o frecvență f (în Hz, sau ω în rad/s), de exemplu ZC(100 nF, 1 kHz).',
  solvedNumerically: 'rezolvat numeric',
  matrixSquare: (fn, r, c) => `${fn}() are nevoie de o matrice pătratică, dar a primit o matrice ${r}×${c}.`,
  matrixUnits: (fn) =>
    `${fn}(): unitățile din această matrice nu se potrivesc între ele. Unitatea fiecărui element trebuie să fie (unitatea rândului) × (unitatea coloanei), ca într-un sistem de ecuații în care fiecare ecuație adună termeni de același fel.`,
  matrixSingular: (fn) => `${fn}(): matricea este singulară (rândurile ei depind unele de altele), deci nu există un singur răspuns.`,
  linsolveLength: (n, m) => `linsolve(A, b) are nevoie ca b să aibă atâtea valori câte rânduri are A (${n}), dar are ${m}.`,
  linsolveUnits: 'linsolve(A, b): unitățile lui b nu se potrivesc cu A. Fiecare bᵢ trebuie să fie de același fel cu termenii din rândul i al lui A·x.',
  matrixShapes: (op, a, b) =>
    `Nu pot ${{ add: 'aduna', subtract: 'scădea', multiply: 'înmulți' }[op]} ${a} și ${b}: dimensiunile lor nu se potrivesc.`,
  matrixDivide: 'Împărțirea la o matrice nu este definită. Folosiți inv(A) sau linsolve(A, b) pentru a rezolva A·x = b.',
  matrixPower: 'O matrice poate fi ridicată doar la o putere întreagă (A^2, A^-1).',
  needsMatrix: (fn, d) => `${fn}() are nevoie de o matrice, de exemplu [1, 2; 3, 4], dar a primit ${d}.`,
  identitySize: 'identity(n) are nevoie de un număr întreg n între 1 și 50.',
  matrixRows: 'Fiecare rând al unei matrice trebuie să aibă același număr de valori.',
  matrixIndex: (r, c) => `Scrieți A[rând, coloană], cu rândul de la 1 la ${r} și coloana de la 1 la ${c}.`,
  sysCount: (eqs, unknowns) =>
    `Un sistem are nevoie de tot atâtea ecuații câte necunoscute, dar ${eqs === 1 ? 'există 1 ecuație' : `există ${eqs} ecuații`} și ${unknowns} necunoscute.`,
  sysUnits: (names) =>
    `Nu am putut stabili unitățile pentru ${names}. Dați o valoare de pornire pentru fiecare cu near, de exemplu: near 1 mA, 1 V.`,
  sysGuesses: (n) => `Dați câte o valoare de pornire pentru fiecare necunoscută după near (${n} valori, separate prin virgule).`,
  sysNonlinear: (names) =>
    `Aceste ecuații nu sunt liniare în ${names}, deci nu pot fi rezolvate ca sistem. Rezolvați-le pe rând cu solve ... for x.`,
  sysSides: (i, a, b) =>
    `În ecuația ${i}, partea stângă este ${a}, dar partea dreaptă este ${b}. Verificați unitățile sau dați valori de pornire cu near.`,
  sysSingular: 'Aceste ecuații nu au o soluție unică: unele depind de celelalte (sau le contrazic).',
  formVariable: (fn) =>
    `${fn}() are nevoie de numele variabilei ca al doilea argument, ca în integral(V(t), t, 0 s, 1 ms).`,
  formArity: (usage) => `Scrieți ${usage}.`,
  formAt: (fn, x, at, msg) => `${fn}(): la ${x} = ${at}: ${msg}`,
  formSingle: (fn) => `${fn}(): formula trebuie să dea o singură valoare pentru fiecare valoare a variabilei.`,
  formKinds: (fn) => `${fn}(): formula dă mărimi de feluri diferite în puncte diferite.`,
  formNotFinite: (fn) => `${fn}(): formula nu are aici o valoare finită (poate tinde la infinit).`,
  integralNoConverge: (fn) =>
    `${fn}(): rezultatul nu s-a stabilizat. Formula poate tinde la infinit în interval sau se poate schimba prea repede; încercați să împărțiți intervalul.`,
  seriesBounds: (fn) => `${fn}(f, k, primul, ultimul) are nevoie de numere întregi pentru primul și ultimul.`,
  seriesTooLong: (fn) => `${fn}(): cel mult un milion de termeni.`,
  stdTwo: 'std() are nevoie de cel puțin două valori.',
  interpTwo: 'Este nevoie de cel puțin două puncte.',
  interpOrder: 'interp(xs, ys, x): valorile xs trebuie să crească (sau să scadă) constant, fără o valoare repetată.',
  interpOutside: (x, a, b) => `interp(): ${x} este în afara tabelului (de la ${a} la ${b}); valorile din afara lui nu sunt ghicite.`,
  pmVector: '± funcționează pe valori individuale, nu pe vectori.',
  pmKinds: (v, u) => `Incertitudinea trebuie să fie de același fel de mărime ca valoarea, dar s-a primit ${v} ± ${u}.`,
  pmOne: 'Folosiți câte un singur ±; puneți între paranteze fiecare valoare cu incertitudinea ei: (a ± b) * (c ± d).',
  pmMissing: 'Scrieți câte o valoare de ambele părți ale lui ±, de exemplu 4.70 ± 0.05 kΩ sau R ± 5 %.',
  uncVector: 'incertitudinea nu este afișată pentru vectori',
  uncComplex: 'incertitudinea nu este afișată pentru valori complexe',
  uncFailed: 'Incertitudinea nu a putut fi propagată: formula nu are valoare imediat lângă acest rezultat.',
  mcFailed: (n, total) =>
    `${n} din cele ${total} extrageri Monte Carlo nu au putut fi calculate: în intervalul incertitudinii formula nu are valoare (de exemplu radicalul unui număr negativ).`,
  mcNote: (n, low, high) => `Monte Carlo, ${n} extrageri; 95 % între ${low} și ${high}`,
  phasorSyntax: 'Scrieți un fazor ca modul∠unghi, cu unitatea unghiului: 5∠30° V sau 2∠-0.5 rad A. Pentru valori păstrate în variabile, folosiți polar(modul, unghi).',
  infinite: (what) => `${what} dă un rezultat infinit.`,
  needsSingle: (fn, kind) => `${fn}() are nevoie aici de o singură valoare, nu de ${kind}.`,
  needsPlain: (fn, d) => `${fn}() are nevoie de un număr fără unitate, dar a primit ${d}.`,
  needsAngle: (fn, d) => `${fn}() are nevoie de un unghi (de exemplu 30°) sau de un număr fără unitate, dar a primit ${d}.`,
  needsSameKind: (fn, a, b) => `${fn}() are nevoie de valori de același fel, dar a primit ${a} și ${b}.`,
  arity: (fn, n, got) => `${fn}() primește ${values(n)}, dar a primit ${got}.`,
  atLeastOne: (fn) => `${fn}() are nevoie de cel puțin o valoare.`,
  needsVector: (fn, d) => `${fn}() are nevoie de un vector, de exemplu [1, 2, 3], dar a primit ${d}.`,
  dotLengths: (a, b) => `dot() are nevoie de doi vectori de aceeași lungime (a primit ${a} și ${b}).`,
  cross3: 'cross() are nevoie de doi vectori cu câte 3 valori.',
  fnCantUse: (fn, ds) => `${fn}() nu poate folosi ${ds.join(', ')}.`,

  cantAdd: (a, b) => `Nu pot aduna ${a} cu ${b}: ${DIFFERENT}.`,
  cantSubtract: (b, a) => `Nu pot scădea ${b} din ${a}: ${DIFFERENT}.`,
  forgotUnit: (x) => ` Ați uitat unitatea de măsură la ${x}?`,
  divisionByZero: 'Împărțire la zero.',
  powerPlain: (d) => `Exponentul din x^y trebuie să fie un număr fără unitate, dar este ${d}.`,
  operatorUnsupported: (op) => `Operatorul „${op}” nu este încă disponibil.`,
  cantUseOperator: (op, ds) => `Nu pot folosi „${op}” cu ${ds.join(' și ')}.`,
  vectorLengths: (a, b) => `Nu pot combina vectori de lungimi diferite (${a} și ${b}).`,

  isTable: (name, first, cols) => `${name} este un tabel de date. Folosiți o coloană, de exemplu ${name}.${first} (coloane: ${cols}).`,
  failedAbove: (name, line) => `${name} nu are valoare, pentru că linia ${line} are o eroare.`,
  definedBelow: (name, line) => `${name} este definit mai jos (linia ${line}). Mutați linia aceea deasupra acesteia.`,
  isFunction: (name) => `${name} este o funcție; folosiți-o așa: ${name}(x).`,
  undefinedUnit: (name, unit) => `${name} nu este definit. Pentru unitatea ${unit}, puneți un număr înaintea ei, de exemplu 1 ${unit}.`,
  undefinedName: (name) => `${name} nu este definit. Definiți-l pe o linie de mai sus, de exemplu ${name} = 10.`,
  inFunction: (sig, msg) => `În ${sig}: ${msg}`,
  varNotFunction: (name) => `${name} este o variabilă, nu o funcție. Pentru înmulțire folosiți *: ${name} * (...)`,
  fnFailedAbove: (name, line) => `${name}() nu poate fi folosită, pentru că linia ${line} are o eroare.`,
  fnDefinedBelow: (name, line) => `${name}() este definită mai jos (linia ${line}). Mutați linia aceea deasupra acesteia.`,
  noFunction: (name) => `Nu există nicio funcție numită ${name}().`,
  didYouMean: (name) => ` Ați vrut să scrieți ${name}?`,
  imaginaryI: () =>
    'Folosiți j pentru unitatea imaginară (convenția din electronică), ca în 3 + 4j. i rămâne liber pentru curenți: ca să-l folosiți ca variabilă, definiți-l pe o linie de mai sus, de exemplu i = 2 mA.',
  builtinName: (name, what) => `„${name}” este un nume predefinit. Alegeți alt nume de ${RO_NAME_KIND[what]}.`,
  noDoubleUnderscore: 'Numele nu pot începe cu „__”.',
  nothingAfterFunction: (name) => `Nu există nimic după „=”. Scrieți o formulă, de exemplu ${name}(x) = x^2.`,
  duplicateParameter: 'Fiecare nume de parametru poate apărea o singură dată.',
  notParameter: (s, sig) => `${s} nu este definit. Adăugați-l ca parametru, ${sig}, sau definiți-l mai sus.`,
  callsItself: (name) => `${name} nu se poate apela pe sine.`,
  nothingAfterVariable: (name) => `Nu există nimic după „=”. Scrieți o valoare, de exemplu ${name} = 4.7 kΩ.`,

  rangeStepZero: 'Pasul unui interval nu poate fi zero.',
  rangeEmpty: 'Intervalul este gol: verificați începutul, pasul și sfârșitul.',
  rangeTooBig: (count, max) => `Intervalul are ${values(count)}; limita este ${max}.`,
  notATable: (name) => `Doar un tabel de date are coloane (nume.coloană), iar ${name || 'aceasta'} nu este un tabel de date.`,
  noColumn: (name, col, cols) => `${name} nu are coloana ${col}. Coloanele lui sunt: ${cols}.`,
  onlyNumbers: 'Aici se pot folosi doar numere.',
  tableWholeLine: 'table() trebuie să fie singur pe linie, de exemplu table(R, I).',
  nestedVectors: 'Fiecare element al unei matrice trebuie să fie o singură valoare, nu o listă.',
  emptyVector: 'Un vector are nevoie de cel puțin o valoare.',
  indexNotVector: (d) => `Doar vectorii pot fi indexați cu [ ], dar aici este ${d}.`,
  oneIndex: 'Folosiți un singur indice, de exemplu v[2].',
  wholeIndex: 'Indicele trebuie să fie un număr întreg, de exemplu v[2].',
  indexOutside: (i, n) => `Indicele ${i} este în afara vectorului (vectorul are ${values(n)}, numerotate de la 1).`,
  listColumns: 'Enumerați coloanele, de exemplu table(R, I, P).',
  columnLengths: (a, b) => `Toate coloanele trebuie să aibă același număr de valori (am găsit ${a} și ${b}).`,

  oneEquals: 'Pe o linie este permis un singur „=”, cu un nume în stânga lui (de exemplu R1 = 4.7 kΩ).',
  noComparisons: 'Comparațiile și condițiile nu sunt încă disponibile.',
  expressionUnsupported: 'Acest tip de expresie nu este încă disponibil.',
  nothingBeforeTo: 'Nu există nimic de calculat înainte de „to”.',
  nothingToCalculate: 'Nu există nimic de calculat.',
  endsEarly: 'Linia se termină prea devreme. Lipsește ceva după un operator?',
  missingClose: 'Lipsește o paranteză de închidere „)”.',
  extraClose: 'Există o paranteză „)” fără „(” pereche.',
  squareMismatch: 'Parantezele drepte [ ] nu se potrivesc.',
  valueMissing: 'Lipsește o valoare, de exemplu sunt doi operatori la rând.',
  unreadable: 'Nu am putut citi această linie. Verificați dacă există greșeli de scriere sau operatori lipsă.',
  internal: 'Ceva nu a mers bine la calculul acestei linii.',

  unknownUnit: (t) => `„${t}” nu este o unitate de măsură cunoscută.`,
  convertNoUnit: (d, u) => `Nu pot converti ${d} în ${u}: numărul nu are unitate de măsură.`,
  convertKind: (d, u, k) => `Nu pot converti ${d} în ${u}, care este ${k}.`,

  axisMix: (a, b, axis) => `Nu pot pune ${a} și ${b} pe aceeași axă ${axis}: ${DIFFERENT}.`,
  plotWhat: 'Spuneți ce să fie reprezentat, de exemplu: plot sin(x) for x = 0 to 6.',
  plotRange: 'Scrieți intervalul sub forma „for x = început to sfârșit”, de exemplu: plot x^2 for x = 0 to 5.',
  missingCurve: 'Lipsește o curbă între două virgule.',
  tooManyCurves: (n) => `Un grafic poate avea cel mult ${n} curbe.`,
  vsOnce: (p) => `Folosiți „vs” o singură dată pentru fiecare curbă: ${p}`,
  plotAgainst: 'Spuneți în funcție de ce să fie reprezentat: „plot y vs x” pentru date sau „plot f(x) for x = 0 to 10” pentru o formulă.',
  rangeEndOne: (end, d) => `${end === 'start' ? 'Începutul' : 'Sfârșitul'} intervalului trebuie să fie o singură valoare, dar este ${d}.`,
  rangeKinds: (name, a, b) =>
    `Intervalul pentru ${name} începe cu ${a}, dar se termină cu ${b}; trebuie să fie mărimi de același fel.`,
  rangeSame: (name) => `Intervalul pentru ${name} începe și se termină la aceeași valoare.`,
  seriesLength: (label, n, m) => `${label} are ${values(n)}, dar x-ul său are ${m}.`,
  vectorPerPoint: (text) => `${text} dă un vector în fiecare punct; reprezentați o singură valoare pe punct.`,
  againstList: (x, d) =>
    `Pentru a reprezenta în funcție de ${x}, acesta trebuie să fie o listă de valori (un vector sau o coloană de tabel), dar este ${d}.`,
  cantFit: (label, msg) => `Nu pot trasa dreapta de regresie pentru ${label}: ${msg}`,
  fitCount: (a, b) => `Dreapta de regresie are nevoie de tot atâtea valori x câte valori y (a primit ${a} și ${b}).`,
  fitTwoPoints: 'Dreapta de regresie are nevoie de cel puțin 2 puncte.',
  fitToLab: 'Calc face doar o dreaptă de regresie simplă. Pentru regresii pe măsurători cu bare de eroare sau ponderi folosiți Lab (lab.tefitzco.com): importați acolo același CSV.',
  fitDistinctX: 'Dreapta de regresie are nevoie de cel puțin două valori x diferite.',
  fitMix: (axis, a, b) => `Valorile ${axis} amestecă ${a} și ${b}.`,

  oneEquation: 'Scrieți o singură ecuație, cu un singur „=”, de exemplu: solve x^2 = 2 for x',
  solveVector: 'solve lucrează cu valori simple, nu cu vectori.',
  bothSides: 'Ambele părți ale ecuației trebuie completate, de exemplu: solve x^2 = 2 for x',
  notInEquation: (u) => `${u} nu apare în ecuație.`,
  nonzeroGuess: 'Folosiți o valoare de pornire diferită de zero.',
  solveUnit: (u, eq) =>
    `Nu am putut deduce unitatea de măsură a lui ${u}. Adăugați o valoare de pornire cu unitate, de exemplu: solve ${eq} for ${u} near 1 V`,
  guessSides: (u, a, b) =>
    `Cu ${u} de felul valorii de pornire, cele două părți sunt ${a} și ${b}. Verificați unitatea valorii de pornire.`,
  noSolutionNear: (u) => `Nu am găsit nicio soluție pentru ${u} în apropierea acelei valori. Încercați altă valoare de pornire.`,
  noSolution: (u, eq) => `Nu am găsit nicio soluție pentru ${u}. Încercați să dați o valoare de pornire: solve ${eq} for ${u} near ...`,

  csvNoData: 'Încă nu există date. Lipiți text CSV sau deschideți un fișier .csv.',
  csvTooManyColumns: (n, max) => `Datele au ${roCount(n, 'o coloană', 'coloane')}; limita este ${max}.`,
  csvHeaderOnly: 'Există un rând de antet, dar niciun rând de date sub el.',
  csvTooManyRows: (n, max) => `Datele au ${roCount(n, 'un rând', 'rânduri')}; limita este ${max}.`,
  csvHeaderUnit: (u, k) => `Unitatea „${u}” din antetul coloanei ${k} nu este o unitate de măsură cunoscută.`,
  csvRowWidth: (r, n, w) => `Rândul ${r} are ${values(n)}, dar primul rând are ${w}.`,
  csvWhere: (r, col) => `rândul ${r}, coloana ${col}`,
  csvEmptyCell: (where) => `Celula din ${where} este goală.`,
  csvNotNumber: (cell, where) => `„${cell}” din ${where} nu este un număr.`,
  csvDoubleUnit: (where) => `Celula din ${where} are propria unitate de măsură, dar antetul dă deja una.`,
  csvColumnMix: (name, a, b) => `Coloana ${name} amestecă ${a} și ${b}.`,
};

export const MESSAGES: Record<MessageLang, Messages> = { en, ro };

let current: Messages = en;

/** Choose the language of the messages produced from now on. */
export function setMessageLanguage(lang: MessageLang): void {
  current = MESSAGES[lang] ?? en;
}

/** The messages in the current language. */
export function M(): Messages {
  return current;
}
