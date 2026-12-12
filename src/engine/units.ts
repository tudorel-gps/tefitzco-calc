// Unit helpers built on math.js's Unit class.
// math.js gives us unit definitions, SI prefixes, conversion and dimension
// vectors. Everything about how units are *written* and *shown* lives here.

import { M } from './messages';
import { create, all, type Unit, type Complex } from 'mathjs';

export const math = create(all, { predictable: true });

/** A single number or quantity. */
export type Scalar = number | Complex | Unit;
/** A matrix: a list of rows of equal length. */
export type Matrix = Scalar[][];
/** What a line or name can hold: a scalar, a vector (list) of scalars, or a matrix. */
export type Value = Scalar | Scalar[] | Matrix;

export function isUnit(v: unknown): v is Unit {
  return typeof v === 'object' && v !== null && (v as { type?: string }).type === 'Unit';
}

export function isVector(v: Value): v is Scalar[] {
  return Array.isArray(v) && !Array.isArray(v[0]);
}

export function isMatrix(v: Value): v is Matrix {
  return Array.isArray(v) && Array.isArray(v[0]);
}

/** Turn the way a person types a unit into the name math.js knows. */
export function normalizeUnitText(text: string): string {
  return text
    .replace(/°C/g, 'degC')
    .replace(/°F/g, 'degF')
    .replace(/°/g, 'deg')
    .replace(/[\u03A9\u2126]/g, 'ohm')
    .replace(/[\u00B5\u03BC]/g, 'u')
    .replace(/·/g, '*');
}

/** Is `name` (already normalized) a single unit math.js knows, prefix allowed? */
export function isUnitName(name: string): boolean {
  return /^[A-Za-z]+$/.test(name) && math.Unit.isValuelessUnit(name);
}

/** Pretty text for a math.js unit atom (prefix + name). */
export function prettyAtom(prefix: string, name: string): string {
  const p = prefix === 'u' ? 'µ' : prefix;
  const n =
    name === 'ohm' ? 'Ω' : name === 'degC' ? '°C' : name === 'degF' ? '°F' : name === 'deg' ? '°' : name;
  return p + n;
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

export function superscript(n: number | string): string {
  return String(n).split('').map((c) => SUPERSCRIPT[c] ?? c).join('');
}

/** Pretty text for a unit string such as "m/s^2" or "kohm" (the text after "to"). */
export function prettyUnitText(text: string): string {
  return normalizeUnitText(text)
    .replace(/\s+/g, '')
    .replace(/[A-Za-z]+/g, (atom) => {
      // split a known prefix off for pretty printing (kohm -> kΩ, uF -> µF)
      for (const special of ['ohm', 'degC', 'degF', 'deg']) {
        if (atom.endsWith(special)) return prettyAtom(atom.slice(0, -special.length), special);
      }
      return atom.startsWith('u') && atom.length > 1 && isUnitName(atom.slice(1)) ? 'µ' + atom.slice(1) : atom;
    })
    .replace(/\^\(?(-?\d+)\)?/g, (_, p: string) => superscript(p))
    .replace(/\*/g, '·');
}

// ---- dimensions -----------------------------------------------------------

// math.js base dimension order:
// MASS, LENGTH, TIME, CURRENT, TEMPERATURE, LUMINOUS_INTENSITY, AMOUNT_OF_SUBSTANCE, ANGLE, BIT
export type Dims = number[];

export const BASE_SYMBOLS = ['kg', 'm', 's', 'A', 'K', 'cd', 'mol', 'rad', 'bit'];

export interface NamedDimension {
  name: string; // plain-language name: "voltage"
  dims: Dims;
  unit: string; // math.js unit to show it in
  prefixable: boolean; // may we put k, m, µ... in front?
  maxPrefix?: number; // largest prefix exponent allowed (e.g. 0 for seconds)
  prefixUnit?: string; // unit the prefix attaches to (g for kg)
}

const d = (...v: number[]): Dims => [...v, ...Array.from({ length: 9 - v.length }, () => 0)];

export const DIMENSIONS: NamedDimension[] = [
  { name: 'length', dims: d(0, 1), unit: 'm', prefixable: true, maxPrefix: 3 },
  { name: 'mass', dims: d(1), unit: 'kg', prefixable: true, prefixUnit: 'g', maxPrefix: 3 },
  { name: 'time', dims: d(0, 0, 1), unit: 's', prefixable: true, maxPrefix: 0 },
  { name: 'current', dims: d(0, 0, 0, 1), unit: 'A', prefixable: true },
  { name: 'temperature', dims: d(0, 0, 0, 0, 1), unit: 'K', prefixable: false },
  { name: 'luminous intensity', dims: d(0, 0, 0, 0, 0, 1), unit: 'cd', prefixable: true },
  { name: 'amount of substance', dims: d(0, 0, 0, 0, 0, 0, 1), unit: 'mol', prefixable: true },
  { name: 'angle', dims: d(0, 0, 0, 0, 0, 0, 0, 1), unit: 'rad', prefixable: false },
  { name: 'area', dims: d(0, 2), unit: 'm^2', prefixable: false },
  { name: 'volume', dims: d(0, 3), unit: 'm^3', prefixable: false },
  { name: 'speed', dims: d(0, 1, -1), unit: 'm/s', prefixable: false },
  { name: 'acceleration', dims: d(0, 1, -2), unit: 'm/s^2', prefixable: false },
  { name: 'frequency', dims: d(0, 0, -1), unit: 'Hz', prefixable: true },
  { name: 'angular speed', dims: d(0, 0, -1, 0, 0, 0, 0, 1), unit: 'rad/s', prefixable: false },
  { name: 'force', dims: d(1, 1, -2), unit: 'N', prefixable: true },
  { name: 'pressure', dims: d(1, -1, -2), unit: 'Pa', prefixable: true },
  { name: 'energy', dims: d(1, 2, -2), unit: 'J', prefixable: true },
  { name: 'power', dims: d(1, 2, -3), unit: 'W', prefixable: true },
  { name: 'density', dims: d(1, -3), unit: 'kg/m^3', prefixable: false },
  { name: 'momentum', dims: d(1, 1, -1), unit: 'kg*m/s', prefixable: false },
  { name: 'charge', dims: d(0, 0, 1, 1), unit: 'C', prefixable: true },
  { name: 'voltage', dims: d(1, 2, -3, -1), unit: 'V', prefixable: true },
  { name: 'resistance', dims: d(1, 2, -3, -2), unit: 'ohm', prefixable: true },
  { name: 'conductance', dims: d(-1, -2, 3, 2), unit: 'S', prefixable: true },
  { name: 'capacitance', dims: d(-1, -2, 4, 2), unit: 'F', prefixable: true },
  { name: 'inductance', dims: d(1, 2, -2, -2), unit: 'H', prefixable: true },
  { name: 'magnetic flux', dims: d(1, 2, -2, -1), unit: 'Wb', prefixable: true },
  { name: 'magnetic flux density', dims: d(1, 0, -2, -1), unit: 'T', prefixable: true },
  { name: 'resistivity', dims: d(1, 3, -3, -2), unit: 'ohm*m', prefixable: false },
  { name: 'conductivity', dims: d(-1, -3, 3, 2), unit: 'S/m', prefixable: false },
  { name: 'permittivity', dims: d(-1, -3, 4, 2), unit: 'F/m', prefixable: false },
  { name: 'permeability', dims: d(1, 1, -2, -2), unit: 'H/m', prefixable: false },
  { name: 'electric field', dims: d(1, 1, -3, -1), unit: 'V/m', prefixable: false },
  { name: 'magnetic field strength', dims: d(0, -1, 0, 1), unit: 'A/m', prefixable: false },
  { name: 'current density', dims: d(0, -2, 0, 1), unit: 'A/m^2', prefixable: false },
  { name: 'heat capacity', dims: d(1, 2, -2, 0, -1), unit: 'J/K', prefixable: false },
  { name: 'specific heat', dims: d(0, 2, -2, 0, -1), unit: 'J/(kg*K)', prefixable: false },
  { name: 'thermal conductivity', dims: d(1, 1, -3, 0, -1), unit: 'W/(m*K)', prefixable: false },
  { name: 'heat flux', dims: d(1, 0, -3), unit: 'W/m^2', prefixable: false },
  { name: 'dynamic viscosity', dims: d(1, -1, -1), unit: 'Pa*s', prefixable: false },
  { name: 'kinematic viscosity', dims: d(0, 2, -1), unit: 'm^2/s', prefixable: false },
  { name: 'volume flow rate', dims: d(0, 3, -1), unit: 'm^3/s', prefixable: false },
  { name: 'mass flow rate', dims: d(1, 0, -1), unit: 'kg/s', prefixable: false },
];

export function dimsOf(v: Value): Dims {
  if (isMatrix(v)) return dimsOf(v[0][0]);
  if (isVector(v)) return v.length ? dimsOf(v[0]) : d();
  return isUnit(v) ? [...v.dimensions] : d();
}

export function isDimensionless(v: Value): boolean {
  return dimsOf(v).every((x) => Math.abs(x) < 1e-12);
}

export function sameDims(a: Dims, b: Dims): boolean {
  return a.every((x, i) => Math.abs(x - b[i]) < 1e-12);
}

export function findDimension(dims: Dims): NamedDimension | undefined {
  return DIMENSIONS.find((nd) => sameDims(nd.dims, dims));
}

/** SI base-unit text for a dimension vector, e.g. kg·m²/(s³·A). */
export function siUnitText(dims: Dims): string {
  const fmt = (i: number, p: number) => BASE_SYMBOLS[i] + (p === 1 ? '' : superscript(+p.toFixed(6)));
  const pos: string[] = [];
  const neg: string[] = [];
  dims.forEach((p, i) => {
    if (p > 1e-12) pos.push(fmt(i, p));
    else if (p < -1e-12) neg.push(fmt(i, -p));
  });
  const top = pos.length ? pos.join('·') : '1';
  if (!neg.length) return top;
  return `${top}/${neg.length > 1 ? `(${neg.join('·')})` : neg[0]}`;
}

/** Plain-language description of what kind of quantity this is. */
export function describeKind(v: Value): string {
  if (isMatrix(v)) return M().matrixOf(v.length, v[0].length);
  if (isVector(v)) return M().vectorOf(v.length);
  if (!isUnit(v) || isDimensionless(v)) return M().plainNumber;
  const nd = findDimension(dimsOf(v));
  if (nd) return M().kind(nd.name);
  return M().quantityIn(siUnitText(dimsOf(v)));
}
