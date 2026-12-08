#!/usr/bin/env node
// Suggests how to bring Xin Wei's (github: xweidp) Act it Out into aio.
//
//   node script/act_it_out/suggest.js path/to/act_it_out [--out dir]
//
// It reads her two versions (version_a_control_solo_reading/ and
// version_b_treatment_turn_taking/, each an index.html, styles.css, app.js and
// audio/) and writes a directory of suggestions, by default
// ./act_it_out_suggestions. Each file there names one of aio's files and gives
// the pieces that could go into it, and how. Nothing is applied: a person reads
// them and copies what they want. The app never reads the directory.
//
// Every piece is compared with what aio has now, and marked
//
//   new        aio has nothing by that name
//   changed    aio has it, differently (both are shown)
//   unchanged  aio has it already, the same (named, not repeated)
//
// so a second run, after her code moves on, points at what's different. What
// aio has that her code doesn't is listed too: aio's own, or something she has
// since removed.
//
// Where things go in aio (the same split ugain makes):
//
//   her index.html <body>          app/views/act_it_out/version_<v>.html.erb
//   her styles.css                 app/assets/stylesheets/act_it_out.css: rules both
//                                  versions have in .act-it-out { }, a version's own
//                                  in .act-it-out:where(.act-it-out-<v>) { }
//   her app.js: text and data      app/javascript/act_it_out/constants.js (both),
//                                  version_<v>.js (one version's own)
//   her app.js: functions          app/javascript/act_it_out/app.js (both),
//                                  version_<v>.js (one version's own)
//   her app.js: the rest           variables and the code that runs on load:
//                                  declared in app.js, run inside start()
//   her audio/                     public/act_it_out/<v>/audio/
//
// A piece is shared when both versions have it the same, ignoring comments.
//
// Only the parts ugain's import brought across are suggested
// (selection.js): what the host app handles itself, like recording, the
// event log, autosave and downloads, is left out, and js/left_out.md says
// what and why. Anything in her app.js the lists don't mention yet, such as
// something she has added since, is shown there to be sorted.

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import postcss from 'postcss';
import * as acorn from 'acorn';
import { PORT, DEAD_TARGETS, NOT_PORTED, PROVIDED, STUB, STALE, CUTS } from './selection.js';

const AIO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MARKER = '.act-it-out-suggestions';
const SCOPE = '.act-it-out';

const VERSIONS = [
  { key: 'a', name: 'Version A', dir: 'version_a_control_solo_reading' },
  { key: 'b', name: 'Version B', dir: 'version_b_treatment_turn_taking' }
];

const AIO_FILES = {
  view: v => `app/views/act_it_out/version_${v}.html.erb`,
  css: 'app/assets/stylesheets/act_it_out.css',
  constants: 'app/javascript/act_it_out/constants.js',
  app: 'app/javascript/act_it_out/app.js',
  version: v => `app/javascript/act_it_out/version_${v}.js`,
  audio: v => `public/act_it_out/${v}/audio`
};

// ── arguments ───────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
if (!args.length || args.includes('-h') || args.includes('--help')) {
  console.log('usage: node script/act_it_out/suggest.js path/to/act_it_out [--out dir]');
  process.exit(args.length ? 0 : 1);
}
const outAt = args.indexOf('--out');
const OUT = resolve(outAt >= 0 ? args[outAt + 1] : 'act_it_out_suggestions');
const SRC = resolve(args.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? fail('no path to an act_it_out checkout given'));

function fail(message) {
  console.error(`suggest: ${message}`);
  process.exit(1);
}

const read = path => readFileSync(path, 'utf8');
const readAio = path => (existsSync(join(AIO, path)) ? read(join(AIO, path)) : null);

// ── markdown ────────────────────────────────────────────────────────────────

function fence(text, lang = '') {
  const longest = Math.max(2, ...(text.match(/`+/g) || []).map(t => t.length));
  const ticks = '`'.repeat(longest + 1);
  return `${ticks}${lang}\n${text.replace(/\s+$/, '')}\n${ticks}`;
}

const STATUS = { new: 'New', changed: 'Changed', unchanged: 'Unchanged' };

function counts(items) {
  const c = { new: 0, changed: 0, unchanged: 0 };
  for (const it of items) c[it.status]++;
  return c;
}

const countLine = c => `${c.new} new, ${c.changed} changed, ${c.unchanged} unchanged`;

// ── helpers ─────────────────────────────────────────────────────────────────

const squash = text => text.replace(/\s+/g, ' ').trim();

function dedent(text) {
  const lines = text.split('\n');
  const indents = lines.filter(l => l.trim()).map(l => l.match(/^ */)[0].length);
  const n = indents.length ? Math.min(...indents) : 0;
  return lines.map(l => l.slice(n)).join('\n');
}

function indent(text, prefix = '  ') {
  return text.split('\n').map(l => (l.trim() ? prefix + l : '')).join('\n');
}

function git(...a) {
  const r = spawnSync('git', ['-C', SRC, ...a], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

// ── cuts ────────────────────────────────────────────────────────────────────

// How many times each of CUTS was made, to report the ones that no longer match.
const cutsMade = new Map(CUTS.map(c => [c, 0]));

const escapeRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The CUTS for one file, made in text; returns the text and the names of the
// cuts made. `names` limits cuts with an `in` to the item they name.
function applyCuts(text, file, names = []) {
  const made = [];
  for (const c of CUTS.filter(c => c.file === file && (!c.in || names.includes(c.in)))) {
    const from = c.loose ? new RegExp(c.from.trim().split(/\s+/).map(escapeRe).join('\\s+') + '\\s*') : c.from;
    if (c.loose ? !from.test(text) : !text.includes(from)) continue;
    text = text.replace(from, c.to);
    cutsMade.set(c, cutsMade.get(c) + 1);
    made.push(c.name);
  }
  return { text, made };
}

// ── html ────────────────────────────────────────────────────────────────────

// Her <body>, less the <script> tags: aio loads the code through importmap.
function herBody(html, where) {
  const m = html.match(/<body[^>]*>([\s\S]*)<\/body>/);
  if (!m) fail(`${where}: no <body>`);
  const scripts = m[1].match(/<script\b[\s\S]*?<\/script>/g) || [];
  let body = scripts.reduce((b, s) => b.replace(s, ''), m[1]);
  // <% would start Ruby in an .erb file.
  body = body.replace(/<%/g, '<%%');
  return { html: dedent(body).trim(), scripts };
}

// What's inside aio's root <div class="act-it-out …">, if the view has one.
function aioBody(erb) {
  if (!erb) return null;
  const open = erb.match(/<div class="act-it-out[^"]*"[^>]*>/);
  const close = erb.lastIndexOf('</div>');
  if (!open || close < 0) return null;
  return dedent(erb.slice(open.index + open[0].length, close)).trim();
}

// ── css ─────────────────────────────────────────────────────────────────────

const isKeyframes = n => n.type === 'atrule' && /keyframes$/.test(n.name);
// At-rules that can't sit inside a style rule, so stay at the top level.
const isTopLevel = n => n.type === 'atrule' && (isKeyframes(n) || ['font-face', 'import', 'charset', 'property', 'layer'].includes(n.name));

// Her page-level selectors belong to the tool's root here: :root, html and
// body become &, the .act-it-out element itself.
function rootToAmpersand(selector) {
  return selector.replace(/^(\s*)(:root|html|body)(?=$|[\s.:#[>+~])/, '$1&');
}

function nested(node) {
  const copy = node.clone();
  const fix = rule => {
    if (rule.parent && isKeyframes(rule.parent)) return;
    rule.selectors = rule.selectors.map(rootToAmpersand);
  };
  if (copy.type === 'rule') fix(copy);
  else if (copy.walkRules && !isKeyframes(copy)) copy.walkRules(fix);
  return copy;
}

// A rule's identity, for finding aio's copy: its selector, or its at-rule
// heading, with the at-rules it sits in.
function cssKey(node) {
  const own = node.type === 'rule' ? squash(node.selector) : node.type === 'atrule' ? `@${node.name} ${squash(node.params)}` : null;
  return own;
}

const cssText = node => squash(node.toString());

// Two sequences as one that keeps both orders: their longest common
// subsequence once ('shared'), and each one's own items where they stood
// ('a' or 'b'). Items are compared by key.
function mergeSequences(a, b, key) {
  const ka = a.map(key), kb = b.map(key);
  const lcs = Array.from({ length: ka.length + 1 }, () => new Uint32Array(kb.length + 1));
  for (let i = ka.length - 1; i >= 0; i--) {
    for (let j = kb.length - 1; j >= 0; j--) {
      lcs[i][j] = ka[i] === kb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const merged = [];
  let i = 0, j = 0;
  while (i < ka.length || j < kb.length) {
    if (i < ka.length && j < kb.length && ka[i] === kb[j]) { merged.push({ item: a[i], other: b[j], owner: 'shared' }); i++; j++; }
    else if (j >= kb.length || (i < ka.length && lcs[i + 1][j] >= lcs[i][j + 1])) { merged.push({ item: a[i], owner: 'a' }); i++; }
    else { merged.push({ item: b[j], owner: 'b' }); j++; }
  }
  return merged;
}

// Both stylesheets as one: what they share once, each version's own rules
// where they stood. Checked: for each version, the rules that apply to it are
// its own file's, in its order.
function mergeCss(sheets) {
  const merged = mergeSequences(sheets[0].nodes, sheets[1].nodes, cssText).map(m => ({ node: m.item, owner: m.owner }));
  VERSIONS.forEach((v, k) => {
    const mine = merged.filter(m => m.owner === 'shared' || m.owner === v.key).map(m => cssText(m.node));
    if (mine.join('\n') !== sheets[k].nodes.map(cssText).join('\n')) fail(`merging the stylesheets reordered ${v.name}'s rules`);
  });
  // Keyframe names are global, so both versions must agree on each.
  const frames = nodes => new Map(nodes.filter(isKeyframes).map(n => [n.params, cssText(n)]));
  const [fa, fb] = sheets.map(s => frames(s.nodes));
  for (const [name, def] of fa) {
    if (fb.has(name) && fb.get(name) !== def) console.warn(`suggest: warning: @keyframes ${name} differs between the versions, and the two share one name`);
  }
  return merged;
}

const blockSelector = owner => (owner === 'shared' ? SCOPE : `${SCOPE}:where(${SCOPE}-${owner})`);

// The suggested stylesheet. Runs of rules with the same owner share a block,
// and the blocks keep her order, so each version gets its own rules in its
// own order: moving a version's rule past a shared one could change which
// wins.
function suggestedStylesheet(merged, source) {
  const parts = [
    `/*\n  Act it Out, both versions: Xin Wei's styles.css${source}.\n\n` +
    `  What both versions have is nested in ${SCOPE} { }, a version's own rules in\n` +
    `  ${SCOPE}:where(${SCOPE}-a) { } or -b. The blocks keep her order. Her :root,\n` +
    `  html and body are & here: the tool's root element.\n*/`
  ];
  let run = null;
  const flush = () => {
    if (run) parts.push(`${blockSelector(run.owner)} {\n${indent(run.nodes.map(n => n.toString().trim()).join('\n\n'))}\n}`);
    run = null;
  };
  for (const { node, owner } of merged) {
    if (isTopLevel(node)) { flush(); parts.push(node.toString().trim()); continue; }
    const n = nested(node);
    if (!run || run.owner !== owner) { flush(); run = { owner, nodes: [] }; }
    run.nodes.push(n);
  }
  flush();
  return parts.join('\n\n') + '\n';
}

// aio's rules now, by where they sit: 'shared', 'a', 'b' or 'top'.
function aioRules(css) {
  const out = [];
  if (!css) return out;
  let root;
  try { root = postcss.parse(css); } catch (e) { console.warn(`suggest: can't parse ${AIO_FILES.css}: ${e.message}`); return out; }
  const ownerOf = sel => {
    const s = squash(sel);
    if (s === SCOPE) return 'shared';
    const m = s.match(/^\.act-it-out:where\(\.act-it-out-(\w+)\)$/);
    return m ? m[1] : null;
  };
  for (const node of root.nodes) {
    if (node.type === 'comment') continue;
    const owner = node.type === 'rule' ? ownerOf(node.selector) : null;
    if (owner) {
      for (const child of node.nodes || []) if (child.type !== 'comment' && child.type !== 'decl') out.push({ owner, node: child });
      for (const child of node.nodes || []) if (child.type === 'decl') out.push({ owner, node: child, decl: true });
    } else {
      out.push({ owner: 'top', node });
    }
  }
  return out;
}

function compareCss(merged, aio) {
  const used = new Set();
  const keyOf = (owner, node) => `${owner}|${cssKey(node)}`;
  const byKey = new Map();
  for (const r of aio) {
    if (r.decl) continue;
    const k = keyOf(r.owner, r.node);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const items = [];
  for (const { node, owner } of merged) {
    if (node.type === 'comment') continue;
    const where = isTopLevel(node) ? 'top' : owner;
    const mine = isTopLevel(node) ? node : nested(node);
    const candidates = (byKey.get(keyOf(where, mine)) || []).filter(r => !used.has(r));
    const same = candidates.find(r => cssText(r.node) === cssText(mine));
    const match = same || candidates[0];
    if (match) used.add(match);
    items.push({
      owner: where, key: cssKey(mine), text: mine.toString().trim(),
      status: same ? 'unchanged' : match ? 'changed' : 'new',
      current: match && !same ? match.node.toString().trim() : null
    });
  }
  const aioOnly = aio.filter(r => !used.has(r) && !r.decl);
  const decls = aio.filter(r => r.decl);
  return { items, aioOnly, decls };
}

// ── js ──────────────────────────────────────────────────────────────────────

const parse = (code, sourceType = 'script') => acorn.parse(code, { ecmaVersion: 'latest', sourceType });

// The code without its comments, for telling whether two copies are the same.
function codeOf(text, sourceType = 'module') {
  const comments = [];
  try {
    acorn.parse(text, { ecmaVersion: 'latest', sourceType, onComment: (block, t, a, b) => comments.push([a, b]) });
  } catch { return squash(text); }
  for (const [a, b] of comments.reverse()) text = text.slice(0, a) + text.slice(b);
  return squash(text);
}

// The comment block directly above a statement: the last paragraph of the gap
// since the previous statement, if that paragraph is all comment.
function leadingComment(js, from, to) {
  const block = js.slice(from, to).split(/\n[ \t]*\n/).pop().trim();
  if (/^(\/\/[^\n]*\n?\s*)+$/.test(block) || /^\/\*[\s\S]*\*\/$/.test(block)) return block;
  return '';
}

// Past a comment on the rest of a statement's last line.
function statementEnd(js, end) {
  const m = js.slice(end).match(/^[ \t]*\/\/[^\n]*/);
  return m ? end + m[0].length : end;
}

function declaredNames(node) {
  if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') return [node.id.name];
  if (node.type === 'VariableDeclaration') return node.declarations.flatMap(d => (d.id.type === 'Identifier' ? [d.id.name] : []));
  return [];
}

// Literal data: copied out of app.js without taking behavior along.
function isData(node) {
  switch (node.type) {
    case 'Literal': return !node.regex;
    case 'TemplateLiteral': return node.expressions.length === 0;
    case 'UnaryExpression': return node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number';
    case 'ArrayExpression': return node.elements.every(e => e && isData(e));
    case 'ObjectExpression':
      return node.properties.every(p => p.type === 'Property' && p.kind === 'init' && !p.method &&
        (!p.computed || p.key.type === 'Literal') && isData(p.value));
    case 'NewExpression':
      return node.callee.type === 'Identifier' && ['Set', 'Map'].includes(node.callee.name) && node.arguments.every(isData);
    default: return false;
  }
}

function hasString(node) {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'Literal') return typeof node.value === 'string';
  if (node.type === 'TemplateLiteral') return true;
  return Object.values(node).some(v => (Array.isArray(v) ? v.some(hasString) : v && v.type && hasString(v)));
}

// Assigned to, or changed with a mutating method, anywhere in app.js.
function mutated(js, name) {
  const target = `\\b${name}\\b(\\s*(\\[[^\\]]*\\]|\\.\\w+))*`;
  return new RegExp(`${target}\\s*(=(?!=)|\\+=|-=)|\\b${name}\\.(push|pop|shift|unshift|splice|sort|reverse|add|set|delete|clear)\\(`)
    .test(js.replace(new RegExp(`\\bconst\\s+${name}\\s*=`), ''));
}

// [start, end) ranges of js to cut for DEAD_TARGETS: in any block, a
// `const x = event.target.closest(SEL)` with SEL dead, the `if (x)` after it,
// and back to the end of the statement before (its comment, the blank line).
function deadRanges(js, ast) {
  const ranges = [];
  const walk = node => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'BlockStatement') {
      node.body.forEach((st, i) => {
        const d = st.type === 'VariableDeclaration' && st.declarations.length === 1 && st.declarations[0];
        const call = d && d.init && d.init.type === 'CallExpression' && d.init;
        const sel = call && call.callee.type === 'MemberExpression' && call.callee.property.name === 'closest' &&
          call.arguments[0] && call.arguments[0].value;
        if (!(sel in DEAD_TARGETS)) return;
        const next = node.body[i + 1];
        if (!(next && next.type === 'IfStatement' && next.test.type === 'Identifier' && next.test.name === d.id.name)) return;
        ranges.push({ sel, at: [i ? node.body[i - 1].end : node.start + 1, next.end] });
      });
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v.type === 'string') walk(v);
    }
  };
  walk(ast);
  return ranges;
}

function cutRanges(text, offset, ranges) {
  const made = [];
  for (const { sel, at: [a, b] } of [...ranges].sort((x, y) => y.at[0] - x.at[0])) {
    if (a >= offset && b <= offset + text.length) {
      text = text.slice(0, a - offset) + text.slice(b - offset);
      made.push(`the ${sel} click branch (${DEAD_TARGETS[sel]})`);
    }
  }
  return { text, made };
}

// What becomes of an item of one version: 'include', or left out with a reason.
function sortItem(it, v, portHits) {
  const name = it.names[0];
  if (it.names.some(n => n in STALE)) return { as: 'stale', why: STALE[it.names.find(n => n in STALE)] };
  const group = NOT_PORTED.find(g => it.names.some(n => g.names.includes(n)) ||
    (!it.names.length && (g.containing || []).some(c => it.src.includes(c))));
  const port = PORT.filter(p => !p.only || p.only === v).filter(p =>
    typeof p === 'string' ? it.names.includes(p)
    : p.name ? it.names.includes(p.name)
    : it.names.length ? false
    : p.statement ? it.src === p.statement
    : it.src.includes(p.containing));
  port.forEach(p => portHits.set(p, (portHits.get(p) || 0) + 1));
  if (port.length) return { as: 'include' };
  if (it.kind === 'constant' && !group) return { as: 'include' };
  if (group) return { as: 'left', group };
  const provided = PROVIDED.find(p => p.names.includes(name));
  if (provided) return { as: 'provided', why: provided.why };
  if (name in STUB) return { as: 'stub', why: STUB[name] };
  return { as: 'unsorted' };
}

// Her app.js as items: { kind: 'constant' | 'function' | 'state' | 'statement', names, text, code }.
function jsItems(js, where) {
  let ast;
  try { ast = parse(js); } catch (e) { fail(`${where}: ${e.message}`); }
  const items = [];
  const dead = deadRanges(js, ast);
  let prev = 0;
  for (const node of ast.body) {
    const start = prev;
    const end = statementEnd(js, node.end);
    prev = end;
    const comment = leadingComment(js, start, node.start);
    const names = declaredNames(node);
    const src = js.slice(node.start, end);
    const deadCut = cutRanges(src, node.start, dead);
    const { text: cut, made } = applyCuts(deadCut.text, 'app', names);
    const text = `${comment ? comment + '\n' : ''}${cut}`;
    const cuts = [...deadCut.made, ...made];
    let kind;
    if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') kind = 'function';
    else if (node.type === 'VariableDeclaration') {
      const d = node.declarations;
      const constant = node.kind === 'const' && d.length === 1 && d[0].id.type === 'Identifier' &&
        d[0].init && isData(d[0].init) && hasString(d[0].init) && !mutated(js, d[0].id.name);
      kind = constant ? 'constant' : 'state';
    } else kind = 'statement';
    items.push({ kind, names, text, src: js.slice(node.start, node.end), cuts, code: codeOf(cut, 'script'), order: node.start });
  }
  return items;
}

// Both versions' items, as shared and each version's own. Named items pair by
// name, the rest by their code; a pair is shared when its code is the same,
// keeping the copy with more comment.
function shareJs(a, b) {
  const key = it => (it.names.length ? `name:${it.names.join(',')}` : `code:${it.code}`);
  const inB = new Map(b.map(it => [key(it), it]));
  const paired = new Set();
  const shared = [], own = { a: [], b: [] };
  for (const it of a) {
    const other = inB.get(key(it));
    if (other && other.code === it.code) {
      paired.add(other);
      shared.push(other.text.length > it.text.length ? other : it);
    } else own.a.push(it);
  }
  for (const it of b) if (!paired.has(it)) own.b.push(it);
  return { shared, own };
}

// aio's JS now: every top-level name, and each file's statements, by file.
function aioJs(files) {
  const names = new Map();
  const codes = [];
  for (const file of files) {
    const js = readAio(file);
    if (js == null) continue;
    let ast;
    try { ast = parse(js, 'module'); } catch (e) { console.warn(`suggest: can't parse ${file}: ${e.message}`); continue; }
    for (let node of ast.body) {
      const exported = node.type === 'ExportNamedDeclaration' && node.declaration;
      if (exported) node = node.declaration;
      const text = js.slice(node.start, node.end);
      const found = declaredNames(node);
      for (const n of found) names.set(n, { file, text, code: codeOf(text) });
      if (!found.length && node.type !== 'ImportDeclaration' && node.type !== 'ExportNamedDeclaration') codes.push({ file, code: codeOf(text) });
    }
  }
  return { names, codes };
}

function compareJs(items, aio) {
  return items.map(it => {
    if (!it.names.length) {
      const found = aio.codes.find(c => c.code === it.code);
      return { ...it, status: found ? 'unchanged' : 'new' };
    }
    const found = it.names.map(n => aio.names.get(n)).filter(Boolean);
    if (!found.length) return { ...it, status: 'new' };
    return { ...it, status: found[0].code === it.code ? 'unchanged' : 'changed', current: found[0] };
  });
}

// A top-level variable as start() sets it: the declaration's keyword dropped,
// so the variable is the module's and the value is set on each start.
function asAssignment(text) {
  const m = text.match(/^((?:[ \t]*(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)[ \t]*\n)*)(const|let|var)\s+/);
  if (!m) return null;
  const out = m[1] + text.slice(m[0].length);
  try {
    const e = parse(out, 'module').body;
    if (e.length === 1 && e[0].type === 'ExpressionStatement' &&
        ['AssignmentExpression', 'SequenceExpression'].includes(e[0].expression.type)) return out;
  } catch { /* not a plain assignment */ }
  return null;
}

// ── audio ───────────────────────────────────────────────────────────────────

function audioFiles(dir) {
  if (!existsSync(dir)) return new Map();
  return new Map(readdirSync(dir).filter(f => /\.(mp3|json|wav|m4a|ogg)$/.test(f)).sort()
    .map(f => [f, createHash('sha1').update(readFileSync(join(dir, f))).digest('hex')]));
}

// ── writing ─────────────────────────────────────────────────────────────────

function prepareOut() {
  if (existsSync(OUT)) {
    if (!statSync(OUT).isDirectory()) fail(`${OUT} exists and isn't a directory`);
    const entries = readdirSync(OUT);
    if (entries.length && !entries.includes(MARKER)) fail(`${OUT} isn't empty and wasn't made by this script; choose another with --out`);
    rmSync(OUT, { recursive: true, force: true });
  }
  mkdirSync(join(OUT, 'html'), { recursive: true });
  mkdirSync(join(OUT, 'css'), { recursive: true });
  mkdirSync(join(OUT, 'js'), { recursive: true });
  writeFileSync(join(OUT, MARKER), 'Written by script/act_it_out/suggest.js; replaced on each run.\n');
}

const write = (path, text) => writeFileSync(join(OUT, path), text.replace(/\n{3,}/g, '\n\n').replace(/\s*$/, '\n'));

function header(title, lines) {
  return `# ${title}\n\n${lines.join('\n')}\n`;
}

// One item of a JS or CSS list, as markdown.
function itemSection(it, lang, label) {
  const parts = [`### ${label} — ${STATUS[it.status].toLowerCase()}`];
  if (it.status === 'changed' && it.current) {
    parts.push(`aio has now${it.current.file ? `, in \`${it.current.file}\`` : ''}:`, fence(it.current.text ?? it.current, lang), 'Hers:');
  }
  if (it.cuts && it.cuts.length) parts.push(`Cut from hers, as the host's to handle: ${it.cuts.join('; ')}.`);
  parts.push(fence(it.text, lang));
  return parts.join('\n\n');
}

function itemList(items, lang, labelOf) {
  const pending = items.filter(it => it.status !== 'unchanged');
  const same = items.filter(it => it.status === 'unchanged');
  const out = [];
  if (pending.length) out.push(pending.map(it => itemSection(it, lang, labelOf(it))).join('\n\n'));
  else out.push('Nothing to add or change.');
  if (same.length) out.push(`Already in aio as she has them: ${same.map(labelOf).map(l => `\`${l}\``).join(', ')}.`);
  return out.join('\n\n');
}

// ── main ────────────────────────────────────────────────────────────────────

if (!existsSync(SRC)) fail(`no act_it_out checkout at ${SRC}`);
for (const v of VERSIONS) {
  for (const f of ['index.html', 'styles.css', 'app.js']) {
    if (!existsSync(join(SRC, v.dir, f))) fail(`${join(SRC, v.dir, f)} is missing`);
  }
}
const commit = git('rev-parse', '--short', 'HEAD');
const dirty = git('status', '--porcelain');
const source = commit ? ` at commit ${commit}${dirty ? ', with uncommitted changes' : ''}` : '';
prepareOut();

const summary = [];

// html
for (const v of VERSIONS) {
  const where = join(v.dir, 'index.html');
  const body = herBody(read(join(SRC, where)), where);
  const { scripts } = body;
  const { text: html, made: htmlCuts } = applyCuts(body.html, 'html');
  const view = AIO_FILES.view(v.key);
  const current = aioBody(readAio(view));
  const status = current == null ? 'new' : squash(current) === squash(html) ? 'unchanged' : 'changed';
  summary.push({ file: `html/version_${v.key}.md`, what: `${v.name}'s markup`, into: view, status: STATUS[status] });
  write(`html/version_${v.key}.md`, [
    header(`${v.name}: the markup`, [
      `From her \`${where}\`${source}: the contents of its \`<body>\`.`,
      '',
      `**Where:** \`${view}\`, inside \`<div class="act-it-out act-it-out-${v.key}" …>\`, in place of what's there. ` +
      `Keep that \`<div>\` itself: its \`data-controller\` is what starts the code.`,
      '',
      `**Status:** ${STATUS[status].toLowerCase()}` +
        (status === 'unchanged' ? ' — the view already has this markup.' : status === 'new' ? ' — the view has no `act-it-out` root yet.' : ' — the view has different markup now.'),
      '',
      `**Left out:** her ${scripts.length} \`<script>\` tag${scripts.length === 1 ? '' : 's'}` +
        (scripts.length ? ` (${scripts.map(s => `\`${squash(s.match(/<script[^>]*>/)[0])}\``).join(', ')})` : '') +
        `. In aio the code is loaded through importmap and started by the \`act-it-out\` Stimulus controller.` +
        (htmlCuts.length ? ` And, being the host's to handle: ${htmlCuts.join('; ')}.` : ''),
      ...(status === 'changed' ? ['', "aio's own additions to the markup, like the topbar's ← link back to the versions, aren't in hers: keep them if you want them."] : [])
    ]),
    fence(html, 'erb')
  ].join('\n'));
}

// css
const sheets = VERSIONS.map(v => {
  const where = join(v.dir, 'styles.css');
  try { return postcss.parse(read(join(SRC, where)), { from: where }); } catch (e) { fail(`${where}: ${e.message}`); }
});
const merged = mergeCss(sheets);
const cssCompare = compareCss(merged, aioRules(readAio(AIO_FILES.css)));
const cssCounts = counts(cssCompare.items);
const runs = merged.reduce((n, m, i) => n + (i === 0 || merged[i - 1].owner !== m.owner ? 1 : 0), 0);
const ownerLabel = o => (o === 'shared' ? 'both versions' : o === 'top' ? 'top level' : `Version ${o.toUpperCase()} only`);
summary.push({ file: 'css/act_it_out.md', what: 'the styles', into: AIO_FILES.css, status: countLine(cssCounts) });
write('css/act_it_out.md', [
  header('The styles', [
    `From her two \`styles.css\`${source}, merged.`,
    '',
    `**Where:** \`${AIO_FILES.css}\`.`,
    '',
    `Of ${merged.filter(m => m.node.type !== 'comment').length} rules, ${merged.filter(m => m.owner === 'shared' && m.node.type !== 'comment').length} are the same in both versions ` +
      `and go in \`${SCOPE} { }\`; ${merged.filter(m => m.owner === 'a' && m.node.type !== 'comment').length} are Version A's own and ` +
      `${merged.filter(m => m.owner === 'b' && m.node.type !== 'comment').length} Version B's, each in \`${SCOPE}:where(${SCOPE}-a) { }\` or \`-b\`. ` +
      `\`:where()\` adds no specificity, so each version gets its own file's rules, in her order, at her specificity.`,
    '',
    `Compared with aio's file now: ${countLine(cssCounts)}.`,
    '',
    '## Two ways to use this',
    '',
    `1. **Replace the whole file** with the stylesheet at the end. Simplest, and what to do the first time. ` +
      `Rules aio has that hers doesn't (listed below) would go; add back any you want.`,
    `2. **Change rule by rule**, from the list below: find each rule by its selector in aio's file, inside the block it names, ` +
      `and paste over it, or add it if it's new. Her order matters where two rules apply to the same element; ` +
      `if in doubt, put a new rule where it stands in the full stylesheet.`,
    '',
    `The full stylesheet keeps her order in ${runs} blocks: a version's rule can't be moved past a shared one without risking ` +
      'a change in which rule wins, so where the two versions interleave, the blocks do too.'
  ]),
  '## Rule by rule',
  '',
  itemList(cssCompare.items, 'css', it => `${it.key} (${ownerLabel(it.owner)})`),
  '',
  '## In aio, not in hers',
  '',
  cssCompare.aioOnly.length
    ? 'aio\'s own, or something she has since removed. Keep what aio needs.\n\n' +
      cssCompare.aioOnly.map(r => `- \`${cssKey(r.node) ?? r.node.type}\` (${ownerLabel(r.owner)})`).join('\n')
    : 'Nothing.',
  ...(cssCompare.decls.length
    ? ['', `aio also sets ${cssCompare.decls.length} propert${cssCompare.decls.length === 1 ? 'y' : 'ies'} directly on the blocks (` +
       cssCompare.decls.map(d => `\`${d.node.prop}\``).join(', ') + "): hers come from her `:root`, `html` and `body` rules, as `&`."]
    : []),
  '',
  '## The full stylesheet',
  '',
  fence(suggestedStylesheet(merged, source), 'css')
].join('\n'));

// js
const portHits = new Map();
const allItems = VERSIONS.map(v => jsItems(read(join(SRC, v.dir, 'app.js')), join(v.dir, 'app.js'))
  .map(it => ({ ...it, sorted: sortItem(it, v.key, portHits) })));
const perVersion = allItems.map(items => items.filter(it => it.sorted.as === 'include'));
const { shared, own } = shareJs(perVersion[0], perVersion[1]);
const aioJsNow = aioJs([AIO_FILES.constants, AIO_FILES.app, ...VERSIONS.map(v => AIO_FILES.version(v.key))]);
const labelJs = it => it.names.length ? it.names.join(', ') : squash(it.text.split('\n').filter(l => !/^\s*\/\//.test(l)).join(' ')).slice(0, 60);
const byKind = (items, kinds) => compareJs(items.filter(it => kinds.includes(it.kind)), aioJsNow);

const constantsShared = byKind(shared, ['constant']);
write('js/constants.md', [
  header('Text and data both versions share', [
    `From her two \`app.js\`${source}: each top-level \`const\` whose value is literal data with text in it ` +
      '(the story, the words, the questions, labels), and that nothing changes. The same in both versions.',
    '',
    `**Where:** \`${AIO_FILES.constants}\`, each with \`export\` in front: \`export const …\`. ` +
      `Files that use one import it: \`import { NAME } from "act_it_out/constants"\`.`,
    '',
    `Compared with aio's file now: ${countLine(counts(constantsShared))}.`
  ]),
  itemList(constantsShared, 'js', labelJs)
].join('\n'));
summary.push({ file: 'js/constants.md', what: 'shared text and data', into: AIO_FILES.constants, status: countLine(counts(constantsShared)) });

const functionsShared = byKind(shared, ['function']);
write('js/app.md', [
  header('Functions both versions share', [
    `From her two \`app.js\`${source}: the functions that are the same in both, ignoring comments.`,
    '',
    `**Where:** \`${AIO_FILES.app}\`, as they are. Add \`export\` in front of any a version's file calls, ` +
      'and import from `act_it_out/constants` the constants they use.',
    '',
    "Her `app.js` ran when its page loaded; aio's runs when the version's page appears, in `start()`. " +
      'The functions need no change for that: the variables they use and the code that ran on load are in `start.md`.',
    '',
    `Compared with aio's files now: ${countLine(counts(functionsShared))}.`
  ]),
  itemList(functionsShared, 'js', labelJs)
].join('\n'));
summary.push({ file: 'js/app.md', what: 'shared functions', into: AIO_FILES.app, status: countLine(counts(functionsShared)) });

for (const v of VERSIONS) {
  const mine = byKind(own[v.key], ['constant', 'function']);
  const other = VERSIONS.find(o => o.key !== v.key);
  write(`js/version_${v.key}.md`, [
    header(`${v.name}'s own text, data and functions`, [
      `From her \`${v.dir}/app.js\`${source}: what ${other.name} doesn't have, or has differently.`,
      '',
      `**Where:** \`${AIO_FILES.version(v.key)}\`, a module of ${v.name}'s own. Constants with \`export\` in front. ` +
        `What it uses from the shared files it imports (\`import { … } from "act_it_out/app"\`), and \`app.js\` reaches ` +
        `${v.name}'s through \`start()\`'s \`version\`.`,
      '',
      "A module can read another's variables but not assign to them. A function here that assigns one of `app.js`'s " +
        'variables has to live in `app.js` instead, with the versions telling it apart.',
      '',
      `Compared with aio's files now: ${countLine(counts(mine))}.`
    ]),
    itemList(mine, 'js', it => `${labelJs(it)} (${it.kind})`)
  ].join('\n'));
  summary.push({ file: `js/version_${v.key}.md`, what: `${v.name}'s own code`, into: AIO_FILES.version(v.key), status: countLine(counts(mine)) });
}

// start: variables and the code that runs on load, in her order. The two
// versions' sequences merged, so what only one version has is marked where it
// stands.
const onLoad = items => items.filter(it => ['state', 'statement'].includes(it.kind)).sort((x, y) => x.order - y.order);
const startMerged = mergeSequences(onLoad(perVersion[0]), onLoad(perVersion[1]), it => it.code);
const startOnly = { a: startMerged.filter(m => m.owner === 'a').length, b: startMerged.filter(m => m.owner === 'b').length };
const startNames = [...new Set(startMerged.filter(m => m.item.kind === 'state').flatMap(m => m.item.names))];
const startBody = startMerged.map(({ item, other, owner }) => {
  const keep = other && other.text.length > item.text.length ? other : item;
  const text = keep.kind === 'state' ? asAssignment(keep.text) ?? `// (as it is: a declaration with no value to set)\n${keep.text}` : keep.text;
  return owner === 'shared' ? text : `// ── Version ${owner.toUpperCase()} only ──\n${text}`;
});
write('js/start.md', [
  header('Variables, and the code that runs on load', [
    `From her two \`app.js\`${source}: the top-level variables (\`let questionIndex = 0;\`, ` +
      '`const reviewList = document.getElementById(…)`) and the statements that run when her page loads ' +
      '(`bindClicks();`, `renderAll();`).',
    '',
    "**Where:** `app.js`'s `start(root, version)`. Her page ran this once, on load. In aio a version's page can " +
      'appear many times without a reload (Turbo), so the variables are declared once and given their values in ' +
      '`start()`, each time, in her order. `document` inside `app.js` is the tool\'s root, so her ' +
      '`document.getElementById` finds the tool\'s own elements.',
    '',
    'Anything that starts something that keeps going — a timer, a listener on `window`, audio — needs undoing ' +
      'in the function `start()` returns, or it outlives the page.',
    '',
    startOnly.a + startOnly.b
      ? `Both versions' sequences are merged below. ${startOnly.a} statement${startOnly.a === 1 ? '' : 's'} only Version A has and ` +
        `${startOnly.b} only Version B has are marked \`// ── Version A only ──\` or \`B\`: \`start()\` runs those only for that ` +
        'version (`if (version === "a") { … }`), or takes them from the version\'s own file.'
      : 'Both versions have the same sequence.',
    '',
    `## Declared once, at the top of \`${AIO_FILES.app}\``,
    '',
    fence(`let ${startNames.join(', ').replace(/(.{1,76})(, |$)/g, (m, line, sep) => `${line}${sep.trim() ? ',\n    ' : ''}`)};`, 'js'),
    '',
    '## Inside `start()`, in this order',
    '',
    fence(startBody.join('\n\n'), 'js')
  ])
].join('\n'));
summary.push({ file: 'js/start.md', what: 'variables and on-load code', into: AIO_FILES.app, status: 'see the file' });

// what was left out, and why
{
  const label = it => it.names.length ? it.names.join(', ') : squash(codeOf(it.src, 'script')).slice(0, 70);
  // An item's names (or code) once, with the versions that have it.
  const gather = as => {
    const seen = new Map();
    allItems.forEach((items, i) => items.filter(it => it.sorted.as === as).forEach(it => {
      const k = label(it);
      if (!seen.has(k)) seen.set(k, { it, versions: [] });
      seen.get(k).versions.push(VERSIONS[i].key.toUpperCase());
    }));
    return [...seen.values()];
  };
  const tag = e => (e.versions.length === 2 ? '' : ` (Version ${e.versions[0]} only)`);
  const groups = NOT_PORTED.map(g => ({ g, found: gather('left').filter(e => e.it.sorted.group === g) })).filter(x => x.found.length);
  const provided = gather('provided'), stubs = gather('stub'), stale = gather('stale'), unsorted = gather('unsorted');
  const missingPort = PORT.filter(p => !portHits.get(p)).map(p => (typeof p === 'string' ? p : p.name || p.statement || p.containing));
  const cutsMissed = CUTS.filter(c => !cutsMade.get(c));
  write('js/left_out.md', [
    header('Left out: what the host handles, and what isn\'t sorted yet', [
      `From her two \`app.js\`${source}. The suggestions include only the parts ugain's import brought across ` +
        '(`script/act_it_out/selection.js`). What follows is the rest: nothing here is suggested for copying.'
    ]),
    '## The host\'s to handle',
    '',
    ...groups.flatMap(({ g, found }) => [`### ${g.label}`, '', g.why, '', found.map(e => `\`${label(e.it)}\`${tag(e)}`).join(', ') + '.', '']),
    '## The host provides these',
    '',
    'The included code calls them. The host writes its own, in place of hers.',
    '',
    provided.length ? provided.map(e => `- \`${label(e.it)}\`: ${e.it.sorted.why}${tag(e)}`).join('\n') : 'None in her code now.',
    '',
    '## Called, but belonging to parts left out',
    '',
    'The included code calls them; an empty function is enough.',
    '',
    stubs.length ? stubs.map(e => `- \`${label(e.it)}\`: ${e.it.sorted.why}${tag(e)}`).join('\n') : 'None in her code now.',
    '',
    '## Stale constants',
    '',
    stale.length ? stale.map(e => `- \`${label(e.it)}\`: ${e.it.sorted.why}${tag(e)}`).join('\n') : 'None in her code now.',
    '',
    '## Not sorted yet',
    '',
    unsorted.length
      ? 'Her app.js has these and `selection.js` doesn\'t mention them: most likely added since. Decide whether each is ' +
        'part of the tool (add it to `PORT`) or the host\'s to handle (add it to `NOT_PORTED`), and run this again.\n\n' +
        unsorted.map(e => `### ${label(e.it)}${tag(e)}\n\n${fence(e.it.text, 'js')}`).join('\n\n')
      : 'Nothing: everything in her app.js is in one of the lists.',
    '',
    ...(missingPort.length || cutsMissed.length ? [
      '## In the lists, not in her code',
      '',
      'Removed or renamed since the lists were made. Update `selection.js`.',
      '',
      ...missingPort.map(n => `- \`PORT\`: \`${n}\``),
      ...cutsMissed.map(c => `- \`CUTS\`: ${c.name}`)
    ] : [])
  ].join('\n'));
  summary.push({ file: 'js/left_out.md', what: 'what\'s left to the host, and why', into: '', status: `${unsorted.length} not sorted yet` });
}

// what aio has that hers doesn't
const herNames = new Set(perVersion.flat().flatMap(it => it.names));
const aioOnlyJs = [...aioJsNow.names].filter(([n]) => !herNames.has(n));
write('js/aio_only.md', [
  header("In aio's JS, not in hers", [
    "Names aio's files declare that her `app.js` doesn't: aio's own (like `start`), or something she has since removed or renamed.",
    'Keep what aio needs.'
  ]),
  aioOnlyJs.length ? aioOnlyJs.map(([n, d]) => `- \`${n}\`, in \`${d.file}\``).join('\n') : 'Nothing.'
].join('\n'));

// audio
const audioLines = [];
for (const v of VERSIONS) {
  const theirs = audioFiles(join(SRC, v.dir, 'audio'));
  const ours = audioFiles(join(AIO, AIO_FILES.audio(v.key)));
  const added = [...theirs.keys()].filter(f => !ours.has(f));
  const changed = [...theirs.keys()].filter(f => ours.has(f) && ours.get(f) !== theirs.get(f));
  const same = [...theirs.keys()].filter(f => ours.get(f) === theirs.get(f));
  const gone = [...ours.keys()].filter(f => !theirs.has(f));
  const from = join(SRC, v.dir, 'audio');
  const to = AIO_FILES.audio(v.key);
  const copy = [...added, ...changed];
  audioLines.push(
    `## ${v.name}`, '',
    `Her \`${v.dir}/audio/\`: ${theirs.size} files. Into \`${to}/\`: ${added.length} new, ${changed.length} changed, ${same.length} unchanged.`, '',
    ...(copy.length ? [
      'To copy the new and changed ones, from aio\'s directory:', '',
      fence([`mkdir -p ${to}`, ...copy.map(f => `cp ${JSON.stringify(join(from, f))} ${to}/`)].join('\n'), 'bash'), ''
    ] : []),
    ...(gone.length ? [`In aio, not in hers (aio's own, or since removed): ${gone.map(f => `\`${f}\``).join(', ')}.`, ''] : [])
  );
  summary.push({ file: 'audio.md', what: `${v.name}'s audio`, into: `${to}/`, status: `${added.length} new, ${changed.length} changed, ${same.length} unchanged` });
}
write('audio.md', [
  header('The audio', [
    'Her recorded clips (`<key>.mp3`) and their word timings (`<key>.json`), per version. ' +
      'Per version rather than shared: the two versions use some of the same names for different recordings.',
    '',
    'Her code asks for `audio/<key>.mp3` next to its page. In aio they\'re served from `public/`, so her code\'s ' +
      '`audio/…` paths need to become `/act_it_out/<v>/audio/…`, wherever it builds them.'
  ]),
  ...audioLines
].join('\n'));

// README
write('README.md', [
  header("Suggestions for bringing Xin Wei's Act it Out into aio", [
    `From \`${SRC}\`${source}, written ${new Date().toISOString().slice(0, 10)} by \`script/act_it_out/suggest.js\`.`,
    '',
    'Nothing here is applied, and the app never reads this directory. Each file names one of aio\'s files and gives ' +
      "her pieces that could go there, marked new, changed or unchanged against what aio has now. Copy what you want; " +
      'leave what you don\'t. Running the script again replaces this directory.',
    '',
    '| File | What | Into | Compared with aio now |',
    '| --- | --- | --- | --- |',
    ...summary.map(s => `| [${s.file}](${s.file}) | ${s.what} | \`${s.into}\` | ${s.status} |`),
    '| [js/aio_only.md](js/aio_only.md) | names aio has that hers doesn\'t | | |',
    '',
    '## A suggested order',
    '',
    '1. `audio.md`: copy the clips, so the pages can play them.',
    '2. `js/constants.md`, `js/app.md`, `js/version_a.md`, `js/version_b.md`: the code.',
    '3. `js/start.md`: the variables and what runs on load, into `start()`.',
    '4. `html/version_a.md`, `html/version_b.md`: the markup.',
    '5. `css/act_it_out.md`: the styles.',
    '',
    'Then open each version in the browser and check the console. ' +
      '`bin/rails test` checks the pages still load for the people who may see them.'
  ])
].join('\n'));

console.log(`suggest: wrote ${relative(process.cwd(), OUT) || '.'}/ from ${SRC}${source}`);
for (const s of summary) console.log(`  ${s.file.padEnd(20)} ${s.status}`);
