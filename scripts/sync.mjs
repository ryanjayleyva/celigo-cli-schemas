#!/usr/bin/env node
// Regenerates .celigo/schemas/*.schema.json from the public celigo/ai skill YAML.
//
//   git clone https://github.com/celigo/ai /tmp/celigo-ai
//   npm install && node scripts/sync.mjs /tmp/celigo-ai
//
// Source of truth upstream is the private celigo/integrator-api-specs; celigo/ai mirrors the public,
// description-rich part of it under skills/*/references/schemas. Each entry below bundles one
// request schema (the writable fields) and its $refs into a single draft-07 file.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

// schema file name -> request schema in celigo/ai (relative to skills/, root key is always "Request")
const SOURCES = {
  'api': 'building-apis/references/schemas/request.yml',
  'connection': 'configuring-connections/references/schemas/request.yml',
  'ediprofile': 'building-b2b/references/schemas/edi-profile-request.yml',
  'export': 'configuring-exports/references/schemas/request.yml',
  'filedefinition': 'building-b2b/references/schemas/file-definition-request.yml',
  'flow': 'building-flows/references/schemas/request.yml',
  'iclient': 'configuring-connections/references/iclient-schemas/request.yml',
  'import': 'configuring-imports/references/schemas/request.yml',
  'lookupcache': 'configuring-lookup-caches/references/schemas/request.yml',
  'mcp-server': 'building-mcp-servers/references/schemas/request.yml',
  'script': 'writing-scripts/references/schemas/request.yml',
  'tool': 'building-tools/references/schemas/request.yml',
};
// No public source for these: hand-kept, only drift-checked against the CLI's spec pack.
// ai-agent and guardrail are narrow views of the import schema (one adaptorType each); upstream only publishes
// them as nested configs (AiAgentConfig / GuardrailConfig), so there is no root to bundle.
const MANUAL = ['integration', 'stack', 'asynchelper', 'on-premise-agent', 'mcp-oauth-provider', 'ai-agent', 'guardrail'];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, '.celigo/schemas');
const src = resolve(process.argv[2] ?? '');
const skills = join(src, 'skills');
if (!process.argv[2] || !existsSync(skills)) {
  console.error('usage: node scripts/sync.mjs <path to a celigo/ai checkout>');
  process.exit(1);
}

const docs = new Map();
const load = (f) => docs.get(f) ?? (docs.set(f, parse(readFileSync(f, 'utf8'))), docs.get(f));
const point = (doc, ptr) => ptr.split('/').filter(Boolean).reduce((n, s) => n[s.replace(/~1/g, '/').replace(/~0/g, '~')], doc);

function bundle(rootFile) {
  const defs = {};
  const hoist = (file, ptr) => {
    const name = (relative(skills, file).replace(/\.yml$/, '').replace(/\/references/, '') + '.' + ptr.replace(/^\//, '').replace(/\//g, '.')).replace(/[^\w.-]/g, '_');
    if (!(name in defs)) {
      defs[name] = {}; // placeholder first so recursive schemas terminate
      defs[name] = walk(point(load(file), ptr), file);
    }
    return { $ref: `#/definitions/${name}` };
  };
  const walk = (node, file, inProps = false) => {
    if (Array.isArray(node)) return node.map((n) => walk(n, file));
    if (node === null || typeof node !== 'object') return node;
    if (typeof node.$ref === 'string') {
      const [path, ptr] = node.$ref.split('#');
      const { $ref, ...rest } = node;
      const ref = hoist(path ? resolve(dirname(file), path) : file, ptr);
      return Object.keys(rest).length ? { allOf: [ref], ...walk(rest, file) } : ref;
    }
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (!inProps && k.startsWith('x-')) continue; // vendor extensions mean nothing to editors
      out[k] = walk(v, file, !inProps && (k === 'properties' || k === 'patternProperties'));
    }
    if (inProps) return out;
    // OpenAPI -> draft-07
    if (out.nullable === true && out.type) out.type = [].concat(out.type, 'null');
    delete out.nullable;
    if ('example' in out) (out.examples ??= [out.example]), delete out.example;
    if (node['x-enumDescriptions'] && out.enum) // shown next to each suggestion in VS Code / Zed
      out.markdownEnumDescriptions = out.enum.map((e) => node['x-enumDescriptions'][e] ?? '');
    return out;
  };
  return { schema: walk(load(rootFile).Request, rootFile), defs };
}

const hasBadRef = (n, defs) =>
  n && typeof n === 'object' && Object.entries(n).some(([k, v]) =>
    k === '$ref' ? !(v.replace('#/definitions/', '') in defs) : hasBadRef(v, defs));

for (const [name, rel] of Object.entries(SOURCES)) {
  const { schema, defs } = bundle(join(skills, rel));
  if (hasBadRef({ schema, defs }, defs)) throw new Error(`${name}: dangling $ref`);
  const out = { $schema: 'http://json-schema.org/draft-07/schema#', title: `Celigo ${name}`, ...schema, definitions: defs };
  writeFileSync(join(outDir, `${name}.schema.json`), JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${name}.schema.json  (${Object.keys(out.properties ?? {}).length} props, ${Object.keys(defs).length} defs)`);
}

const sha = execSync('git rev-parse HEAD', { cwd: src }).toString().trim();
const date = execSync('git log -1 --format=%cs', { cwd: src }).toString().trim();
writeFileSync(join(outDir, 'SOURCE.json'), JSON.stringify({ repo: 'celigo/ai', commit: sha, committed: date, synced: Object.keys(SOURCES), manual: MANUAL }, null, 2) + '\n');
console.log(`pinned celigo/ai ${sha.slice(0, 7)} (${date})`);

// Drift check for the hand-kept schemas against the CLI's cached spec pack (names only; the pack has no docs).
const specs = join(process.env.HOME, '.celigo/specs');
const latest = existsSync(specs) && readdirSync(specs).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
if (latest) {
  const pack = JSON.parse(readFileSync(join(specs, latest, 'schemas.json'), 'utf8'));
  for (const name of MANUAL) {
    const rootKey = name === 'on-premise-agent' ? 'agent' : name.replace(/-/g, ''); // the pack's name for it
    const idx = pack.roots[rootKey];
    if (idx === undefined) { console.log(`drift ${name}: no root "${rootKey}" in CLI pack ${latest}`); continue; }
    const mine = Object.keys(JSON.parse(readFileSync(join(outDir, `${name}.schema.json`), 'utf8')).properties ?? {});
    const missing = Object.keys(pack.defs[idx].p ?? {}).filter((p) => !mine.includes(p));
    console.log(`drift ${name} vs CLI pack ${latest}: ${missing.length ? 'missing ' + missing.join(', ') : 'none'}`);
  }
}
