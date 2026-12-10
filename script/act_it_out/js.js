#!/usr/bin/env node
// One version of Xin Wei's Act it Out: her app.js, for aio, unchanged.
//
//   node script/act_it_out/js.js path/to/act_it_out/version_a_control_solo_reading
//
// Prints, to standard output, the folder's app.js with every line that's
// printed exactly as she has it, byte for byte, in her order, for aio's
// vendor/act_it_out/version_<v>/app.js. Nothing is written into aio; look it
// over and copy it in, or send it to the file:
//
//   node script/act_it_out/js.js …/version_a_control_solo_reading > vendor/act_it_out/version_a/app.js
//
// aio runs it as her page did: a plain script at the end of the version's
// page, after app/javascript/act_it_out/host.js, and every visit to the page
// is a full page load (see the version's view).
//
// Only whole lines are left out, so a diff with hers is nothing but deletions.
// They're the parts the host handles itself (selection.js):
//   - top-level functions, variables and statements in NOT_PORTED (recording,
//     the mic check, the event log, autosave, downloads, the review list, the
//     start screen) and STALE;
//   - her versions of what the host provides instead (PROVIDED: logEvent,
//     stopRecording, …) and of what can be empty (STUB): host.js defines them;
//   - inside the functions kept, the click branches for DEAD_TARGETS and the
//     lines of the code CUTS.
// What can't be left out by whole lines is kept, and reported. Everything
// else of hers is kept, including anything the lists don't mention.
//
// Then it checks what's left: that it still parses, and which names it uses
// that nothing declares any more (neither her kept code, host.js, nor the
// browser). Those it reports, for host.js to provide.

import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as acorn from 'acorn';
import { NOT_PORTED, PROVIDED, STUB, STALE, DEAD_TARGETS, CUTS } from './selection.js';

const AIO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOST = join(AIO, 'app/javascript/act_it_out/host.js');

const args = process.argv.slice(2);
if (!args.length || args.includes('-h') || args.includes('--help')) {
  console.error('usage: node script/act_it_out/js.js path/to/version_<v>_folder');
  process.exit(args.length ? 0 : 1);
}

function fail(message) {
  console.error(`js: ${message}`);
  process.exit(1);
}

const DIR = resolve(args.find(a => !a.startsWith('--')) ?? fail('no folder given'));
const FILE = join(DIR, 'app.js');
if (!existsSync(FILE)) fail(`no app.js in ${DIR}`);

const git = (...a) => {
  const r = spawnSync('git', ['-C', DIR, ...a], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const commit = git('rev-parse', '--short', 'HEAD');
const dirty = git('status', '--porcelain', '.');

const js = readFileSync(FILE, 'utf8');
const parse = (code, sourceType = 'script') => acorn.parse(code, { ecmaVersion: 'latest', sourceType, locations: true });
let ast;
try { ast = parse(js); } catch (e) { fail(`${FILE}: ${e.message}`); }

// Her lines, each with its own line ending, and where each starts and ends.
const lines = js.match(/[^\n]*\n|[^\n]+$/g) || [];
const starts = [];
lines.reduce((at, l) => { starts.push(at); return at + l.length; }, 0);
const lineOf = offset => {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
  return lo;
};
const bare = i => lines[i].replace(/\r?\n$/, '');

const drop = new Map(); // line index → why
const notes = [];

// Leave out [a, b): the lines wholly inside it go, and it must be nothing but
// whole lines and blank space, or nothing goes and it's reported.
function dropRange(a, b, why) {
  const first = lineOf(a), last = lineOf(Math.max(a, b - 1));
  const before = js.slice(starts[first], a), after = js.slice(b, starts[last] + bare(last).length);
  if (before.trim() || (after.trim() && !/^\s*\/\/.*$/.test(after))) {
    notes.push(`kept, because it isn't whole lines (lines ${first + 1}–${last + 1}): ${why}`);
    return false;
  }
  for (let i = first; i <= last; i++) drop.set(i, why);
  return true;
}

// The comment directly above a statement, from the line after the previous
// statement: its start offset, or the statement's own if there's none.
function withComment(prevEnd, node) {
  const gap = js.slice(prevEnd, node.start);
  const block = gap.split(/\n[ \t]*\n/).pop();
  const trimmed = block.trim();
  if (trimmed && (/^(\/\/[^\n]*\n?\s*)+$/.test(trimmed) || /^\/\*[\s\S]*\*\/$/.test(trimmed))) {
    return node.start - block.length + block.indexOf(trimmed);
  }
  return node.start;
}

// Past a comment on the rest of a statement's last line.
const statementEnd = end => {
  const m = js.slice(end).match(/^[ \t]*\/\/[^\n]*/);
  return m ? end + m[0].length : end;
};

const declaredNames = node => {
  if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') return [node.id.name];
  if (node.type === 'VariableDeclaration') return node.declarations.flatMap(d => (d.id.type === 'Identifier' ? [d.id.name] : []));
  return [];
};

// The host's share, by name.
const hostNames = new Map();
for (const g of NOT_PORTED) for (const n of g.names) hostNames.set(n, `${g.label}: the host's`);
for (const p of PROVIDED) for (const n of p.names) hostNames.set(n, `${p.why}: the host provides it (host.js)`);
for (const [n, why] of Object.entries(STUB)) hostNames.set(n, `${why}: host.js has it empty`);
for (const [n, why] of Object.entries(STALE)) hostNames.set(n, `stale: ${why}`);
const containing = NOT_PORTED.flatMap(g => (g.containing || []).map(c => [c, `${g.label}: the host's`]));

// 1. Top-level statements that are the host's.
const kept = [];
let prevEnd = 0;
for (const node of ast.body) {
  const end = statementEnd(node.end);
  const from = withComment(prevEnd, node);
  prevEnd = end;
  const names = declaredNames(node);
  const src = js.slice(node.start, node.end);
  const theirs = names.filter(n => hostNames.has(n));
  if (names.length && theirs.length && theirs.length < names.length) {
    notes.push(`kept, because it declares some of the host's names and some not (line ${lineOf(node.start) + 1}): ${names.join(', ')}`);
    kept.push(node);
    continue;
  }
  const why = theirs.length ? hostNames.get(theirs[0])
    : !names.length ? (containing.find(([c]) => src.includes(c)) || [])[1]
    : null;
  if (why) {
    if (!dropRange(from, end, `${names.length ? names.join(', ') : src.split('\n')[0].trim().slice(0, 50)} (${why})`)) kept.push(node);
  } else {
    kept.push(node);
  }
}

// 2. Inside what's kept: the DEAD_TARGETS click branches. A `const x =
// event.target.closest(SEL)` with SEL dead, the `if (x)` after it, and the
// comment above.
const walk = (node, visit) => {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) v.forEach(c => walk(c, visit));
    else if (v && typeof v.type === 'string') walk(v, visit);
  }
};
for (const top of kept) {
  walk(top, node => {
    if (node.type !== 'BlockStatement') return;
    node.body.forEach((st, i) => {
      const d = st.type === 'VariableDeclaration' && st.declarations.length === 1 && st.declarations[0];
      const call = d && d.init && d.init.type === 'CallExpression' && d.init;
      const sel = call && call.callee.type === 'MemberExpression' && call.callee.property.name === 'closest' &&
        call.arguments[0] && call.arguments[0].value;
      if (!(sel in DEAD_TARGETS)) return;
      const next = node.body[i + 1];
      if (!(next && next.type === 'IfStatement' && next.test.type === 'Identifier' && next.test.name === d.id.name)) return;
      const from = withComment(i ? node.body[i - 1].end : node.start + 1, st);
      dropRange(from, statementEnd(next.end), `the ${sel} click branch (${DEAD_TARGETS[sel]})`);
    });
  });
}

// 3. The code CUTS, as whole lines: of the lines its `from` covers, those its
// `to` keeps, in order, stay, and the rest go. One whose `to` isn't a part of
// its `from` would change a line, so it isn't made.
const squash = t => t.trim().replace(/\s+/g, ' ');
const textLines = t => t.split('\n').map(squash).filter(Boolean);
for (const c of CUTS.filter(c => c.file === 'app')) {
  const want = textLines(c.from), keep = textLines(c.to);
  const at = lines.findIndex((_, k) => want.every((w, j) => lines[k + j] !== undefined && squash(bare(k + j)) === w));
  if (at < 0) { notes.push(`not found, so nothing left out: ${c.name}`); continue; }
  const run = want.map((_, j) => at + j);
  const stays = [];
  let j = 0;
  for (const i of run) if (j < keep.length && squash(bare(i)) === keep[j]) { stays.push(i); j++; }
  if (j < keep.length) { notes.push(`kept, because leaving it out would change a line: ${c.name}`); continue; }
  for (const i of run) if (!stays.includes(i)) drop.set(i, c.name);
}

// A blank line left next to another by what's gone goes too.
const keptIndexes = lines.map((_, i) => i).filter(i => !drop.has(i));
keptIndexes.forEach((i, k) => {
  const next = keptIndexes[k + 1];
  if (next !== undefined && !bare(i).trim() && !bare(next).trim() && [...Array(next - i - 1)].some((_, d) => drop.has(i + 1 + d))) {
    drop.set(i, 'a blank line next to another, once what was between them went');
  }
});

const out = lines.filter((_, i) => !drop.has(i)).join('');
process.stdout.write(out);

// 4. Check what's left.
console.error(`js: ${basename(DIR)}/app.js${commit ? ` at commit ${commit}${dirty ? ', with uncommitted changes' : ''}` : ''}: ` +
  `${lines.length - drop.size} of ${lines.length} lines copied`);
const byWhy = new Map();
for (const [i, why] of [...drop].sort((x, y) => x[0] - y[0])) {
  if (why.startsWith('a blank line')) continue;
  byWhy.set(why, [...(byWhy.get(why) || []), i + 1]);
}
const ranges = nums => {
  const r = [];
  for (const n of nums) { const last = r[r.length - 1]; if (last && n === last[1] + 1) last[1] = n; else r.push([n, n]); }
  return r.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ');
};
for (const [why, at] of byWhy) console.error(`  left out ${at.length === 1 ? 'line' : 'lines'} ${ranges(at)}: ${why}`);
for (const n of notes) console.error(`  ${n}`);

let left;
try { left = parse(out); } catch (e) { console.error(`  what's left doesn't parse: ${e.message}`); process.exit(2); }

// Names her kept code uses that nothing declares: not her kept code, not
// host.js, not the browser.
const BROWSER = new Set([
  'window', 'document', 'navigator', 'performance', 'Audio', 'AudioContext', 'webkitAudioContext', 'SpeechSynthesisUtterance',
  'speechSynthesis', 'requestAnimationFrame', 'cancelAnimationFrame', 'fetch', 'Blob', 'File', 'FileReader', 'URL', 'MediaRecorder',
  'CSS', 'indexedDB', 'localStorage', 'sessionStorage', 'location', 'history', 'alert', 'confirm', 'prompt', 'getComputedStyle',
  'matchMedia', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'Image', 'Option',
  'innerWidth', 'innerHeight', 'devicePixelRatio', 'screen', 'crypto'
]);
function undeclared(tree) {
  const bound = new Set(), used = new Map();
  const bind = p => {
    if (!p) return;
    if (p.type === 'Identifier') bound.add(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => bind(q.value || q.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(bind);
    else if (p.type === 'AssignmentPattern') bind(p.left);
    else if (p.type === 'RestElement') bind(p.argument);
  };
  const visit = (node, parent, key) => {
    if (!node || typeof node.type !== 'string') return;
    switch (node.type) {
      case 'VariableDeclarator': bind(node.id); break;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression':
      case 'ClassDeclaration': case 'ClassExpression':
        if (node.id) bind(node.id);
        (node.params || []).forEach(bind);
        break;
      case 'CatchClause': bind(node.param); break;
      case 'Identifier': {
        const property = parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed) ||
          ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') &&
            key === 'key' && !parent.computed && !parent.shorthand));
        const binding = parent && ['VariableDeclarator', 'FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression',
          'ClassDeclaration', 'ClassExpression', 'CatchClause', 'LabeledStatement', 'BreakStatement', 'ContinueStatement']
          .includes(parent.type) && key !== 'init' && key !== 'body';
        if (!property && !binding && !used.has(node.name)) used.set(node.name, node.loc.start.line);
        break;
      }
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'type' || k === 'start' || k === 'end' || k === 'loc') continue;
      if (Array.isArray(v)) v.forEach(c => visit(c, node, k));
      else if (v && typeof v.type === 'string') visit(v, node, k);
    }
  };
  visit(tree);
  return { used, bound };
}

const hostDeclares = new Set();
if (existsSync(HOST)) {
  try { undeclared(parse(readFileSync(HOST, 'utf8'))).bound.forEach(n => hostDeclares.add(n)); }
  catch (e) { console.error(`  can't parse ${HOST}: ${e.message}`); }
} else {
  console.error(`  no ${HOST}, so none of the host's functions are counted as declared`);
}
const { used, bound } = undeclared(left);
const missing = [...used].filter(([n]) => !bound.has(n) && !hostDeclares.has(n) && !BROWSER.has(n) && !(n in globalThis));
if (missing.length) {
  console.error(`  used but declared by nothing (not hers, not host.js, not the browser): ` +
    missing.map(([n, line]) => `${n} (first at line ${line} of the copy)`).join(', '));
} else {
  console.error('  every name it uses is declared: by her kept code, host.js, or the browser');
}
