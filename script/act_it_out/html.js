#!/usr/bin/env node
// One version of Xin Wei's Act it Out: her markup, for aio, unchanged.
//
//   node script/act_it_out/html.js path/to/act_it_out/version_a_control_solo_reading
//
// Prints, to standard output, the lines of the folder's index.html between
// its <body> and </body> lines, exactly as they are, for aio's
// app/views/act_it_out/_version_<v>_body.html.erb. Nothing is written into
// aio; look it over and copy it in, or send it to the file:
//
//   node script/act_it_out/html.js …/version_a_control_solo_reading > app/views/act_it_out/_version_a_body.html.erb
//
// Exactly as they are: every line it prints is one of hers, byte for byte, in
// her order, so the copy can be diffed with her index.html. What aio puts
// around it (the page title, the act-it-out <div> that starts the code) is in
// aio's version_<v>.html.erb, not here.
//
// Only whole lines are left out, so the diff is nothing but deletions:
//   - her <script> line: aio loads the code through importmap;
//   - the lines of what the host handles (the review page's download panel,
//     the teacher's reset button): selection.js's CUTS for 'html'. Of a cut,
//     the lines its replacement keeps (the panel's Exit & Start Next Child
//     button) stay as she has them.
// What it left out, and anything it couldn't leave out by whole lines, it
// reports on standard error. A line it would have to change to leave
// something out is kept, and reported, rather than changed.

import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CUTS } from './selection.js';

const args = process.argv.slice(2);
if (!args.length || args.includes('-h') || args.includes('--help')) {
  console.error('usage: node script/act_it_out/html.js path/to/version_<v>_folder');
  process.exit(args.length ? 0 : 1);
}

function fail(message) {
  console.error(`html: ${message}`);
  process.exit(1);
}

const DIR = resolve(args.find(a => !a.startsWith('--')) ?? fail('no folder given'));
const INDEX = join(DIR, 'index.html');
if (!existsSync(INDEX)) fail(`no index.html in ${DIR}`);

const git = (...a) => {
  const r = spawnSync('git', ['-C', DIR, ...a], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const commit = git('rev-parse', '--short', 'HEAD');
const dirty = git('status', '--porcelain', '.');

// Her lines, each with its own line ending, so they come out as they went in.
const source = readFileSync(INDEX, 'utf8');
const lines = source.match(/[^\n]*\n|[^\n]+$/g) || [];
const bare = l => l.replace(/\r?\n$/, '');

// The lines strictly between the <body> line and the </body> line. Each must
// be a line of its own, or what's between them isn't whole lines of hers.
const open = lines.findIndex(l => /<body[\s>]/i.test(l));
const close = lines.findLastIndex(l => /<\/body>/i.test(l));
if (open < 0 || close < 0 || close <= open) fail(`${INDEX}: no <body> … </body>`);
if (!/^\s*<body[^>]*>\s*$/i.test(bare(lines[open]))) fail(`${INDEX}:${open + 1}: <body> shares its line with other markup`);
if (!/^\s*<\/body>\s*$/i.test(bare(lines[close]))) fail(`${INDEX}:${close + 1}: </body> shares its line with other markup`);

// Indexes into lines of the body, and those to leave out.
const body = [];
for (let i = open + 1; i < close; i++) body.push(i);
const drop = new Map(); // index → why
const notes = [];

// Her <script> lines.
for (const i of body) {
  const l = bare(lines[i]);
  if (!/<script\b/i.test(l)) continue;
  if (/^\s*<script\b[^>]*>\s*<\/script>\s*$/i.test(l)) drop.set(i, 'her <script> tag');
  else notes.push(`line ${i + 1}: a <script> that isn't a line of its own (or has code in it), kept: ${l.trim()}`);
}

// The CUTS, as whole lines. A cut's `from` is found as a run of her lines
// (compared without their indentation); of that run, the lines its `to`
// keeps, in order, stay, and the rest go.
const squash = t => t.trim().replace(/\s+/g, ' ');
const fromLines = t => t.split('\n').map(squash).filter(Boolean);
for (const c of CUTS.filter(c => c.file === 'html')) {
  const want = fromLines(c.from);
  const keep = fromLines(c.to);
  const at = body.findIndex((_, k) => want.every((w, j) => body[k + j] !== undefined && squash(bare(lines[body[k + j]])) === w));
  if (at < 0) { notes.push(`not found, so nothing left out: ${c.name}`); continue; }
  const run = want.map((_, j) => body[at + j]);
  let j = 0;
  const kept = [];
  for (const i of run) {
    if (j < keep.length && squash(bare(lines[i])) === keep[j]) { kept.push(i); j++; }
  }
  if (j < keep.length) { notes.push(`can't be left out by whole lines, so kept as hers: ${c.name}`); continue; }
  for (const i of run) if (!kept.includes(i)) drop.set(i, c.name);
}

// <% would start Ruby in the .erb file. Reported, not changed.
for (const i of body) {
  if (!drop.has(i) && lines[i].includes('<%')) notes.push(`line ${i + 1} has "<%", which ERB would read as Ruby: ${bare(lines[i]).trim()}`);
}

process.stdout.write(body.filter(i => !drop.has(i)).map(i => lines[i]).join(''));

// What was left out, by reason, as her line numbers.
const ranges = nums => {
  const out = [];
  for (const n of nums) {
    const last = out[out.length - 1];
    if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ');
};
console.error(`html: ${basename(DIR)}/index.html${commit ? ` at commit ${commit}${dirty ? ', with uncommitted changes' : ''}` : ''}: ` +
  `lines ${open + 2}–${close} (the <body>), ${body.length - drop.size} of ${body.length} copied`);
const byWhy = new Map();
for (const [i, why] of [...drop].sort((x, y) => x[0] - y[0])) byWhy.set(why, [...(byWhy.get(why) || []), i + 1]);
for (const [why, at] of byWhy) console.error(`  left out line${at.length === 1 ? '' : 's'} ${ranges(at)}: ${why}`);
for (const n of notes) console.error(`  ${n}`);
