// Built-in constants. A variable with the same name defined in the notebook
// takes priority over these.

import { math, type Scalar } from './units';

export interface Constant {
  value: Scalar;
  /** LaTeX for the symbol. */
  tex: string;
  description: string;
  /** Show the number when substituting values into a formula (false for π, e). */
  substitute: boolean;
}

const c = (value: number, unit: string | null, tex: string, description: string): Constant => ({
  value: unit ? math.unit(value, unit) : value,
  tex,
  description,
  substitute: unit !== null,
});

const EPS0 = c(8.8541878188e-12, 'F/m', '\\varepsilon_{0}', 'vacuum permittivity (CODATA 2022)');
const MU0 = c(1.25663706127e-6, 'N/A^2', '\\mu_{0}', 'vacuum permeability (CODATA 2022)');

export const CONSTANTS: Record<string, Constant> = {
  pi: c(Math.PI, null, '\\pi', 'pi'),
  π: c(Math.PI, null, '\\pi', 'pi'),
  e: c(Math.E, null, 'e', "Euler's number"),
  g: c(9.80665, 'm/s^2', 'g', 'standard gravity'),
  c: c(299792458, 'm/s', 'c', 'speed of light in vacuum (exact)'),
  ε0: EPS0,
  eps0: EPS0,
  μ0: MU0,
  mu0: MU0,
  kB: c(1.380649e-23, 'J/K', 'k_{\\mathrm{B}}', 'Boltzmann constant (exact)'),
  q: c(1.602176634e-19, 'C', 'q', 'elementary charge (exact)'),
  j: { value: math.complex(0, 1), tex: '\\mathrm{j}', description: 'imaginary unit (j² = −1)', substitute: false },
};
