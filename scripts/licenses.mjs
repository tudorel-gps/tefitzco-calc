// Writes public/LICENSE.txt (this project's license) and
// public/THIRD_PARTY_LICENSES.txt (the licenses of the libraries that end up
// in the built site), from the files shipped in node_modules.
// Run with: npm run licenses (the build runs it too).

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath decodes %20 and drive letters; .pathname does not, so a
// checkout in a folder with spaces failed to build on Windows.
const root = fileURLToPath(new URL('..', import.meta.url));
const nm = join(root, 'node_modules');

// Libraries bundled into the site: KaTeX (with its fonts), math.js and the
// packages math.js depends on at run time.
const mathjs = JSON.parse(readFileSync(join(nm, 'mathjs', 'package.json'), 'utf8'));
const packages = ['katex', 'mathjs', ...Object.keys(mathjs.dependencies).sort()];

// Packages that ship no license file: where their license text is found instead.
const LICENSE_IN_SOURCE = {
  seedrandom: { file: 'seedrandom.js', note: 'License text from the header of seedrandom.js.' },
  'javascript-natural-sort': {
    file: 'naturalSort.js',
    note: 'naturalSort.js says "Released under MIT license"; the standard MIT license text follows.',
  },
};

const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

function licenseText(name, dir, pkg) {
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|notice)(\.(md|txt))?$/i.test(f)).sort();
  if (files.length) return files.map((f) => readFileSync(join(dir, f), 'utf8').trim()).join('\n\n');
  const src = LICENSE_IN_SOURCE[name];
  if (!src) throw new Error(`No license file found for ${name}; add it to LICENSE_IN_SOURCE.`);
  const code = readFileSync(join(dir, src.file), 'utf8');
  const header = /^\/\*([\s\S]*?)\*\//.exec(code)?.[1] ?? '';
  if (/Permission is hereby granted/.test(header)) return `${src.note}\n\n${header.trim()}`;
  const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name ?? 'the authors';
  return `${src.note}\n\nCopyright (c) ${author}\n\n${MIT_TEXT}`;
}

const sections = packages.map((name) => {
  const dir = join(nm, name);
  if (!existsSync(dir)) throw new Error(`${name} is not installed; run npm install.`);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? '';
  return [
    '='.repeat(78),
    `${name} ${pkg.version} (${pkg.license})`,
    repo.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, ''),
    '='.repeat(78),
    '',
    licenseText(name, dir, pkg),
    '',
  ].join('\n');
});

const intro = `Third-party software in Tefitzco Calc
=====================================

The Tefitzco Calc website includes the following open-source libraries.
Their licenses and notices are reproduced below as their terms require.

`;

// KaTeX's code is MIT, but its fonts (dist/fonts) carry their own license,
// stated inside each font file.
const KATEX_FONTS = `${'='.repeat(78)}
KaTeX fonts (KaTeX_*.woff2, .woff, .ttf, bundled with katex)
${'='.repeat(78)}

Copyright (c) 2009-2010 Design Science, Inc. (www.mathjax.org)
Copyright (c) 2014-2018 Khan Academy (www.khanacademy.org)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
The license is available with a FAQ at: https://openfontlicense.org
`;


mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public', 'THIRD_PARTY_LICENSES.txt'), [intro, sections[0], KATEX_FONTS, ...sections.slice(1)].join('\n'));
writeFileSync(join(root, 'public', 'LICENSE.txt'), readFileSync(join(root, 'LICENSE'), 'utf8'));
console.log(`Wrote public/THIRD_PARTY_LICENSES.txt (${packages.length} packages) and public/LICENSE.txt`);
