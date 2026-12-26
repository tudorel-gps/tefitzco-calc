// Every message the calculation engine shows to a person.

export const M = {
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
