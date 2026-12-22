# Celigo CLI Schemas

![Neovim suggesting integration.json properties from the Celigo CLI schema, with the description of the highlighted property beside the list](assets/auto-suggestion-preview.png)

**NOTE:** This is an unaffiliated, personally maintained project. It is not
a Celigo product, is not endorsed by Celigo, and is not covered by Celigo
support. The schemas are derived from Celigo's public
[celigo/ai](https://github.com/celigo/ai) repository, see
[Credits and licensing](#credits-and-licensing).

JSON Schemas and editor configuration for Celigo CLI projects. With a schema
mapped to a resource file, a JSON language server gives you property
completion, hover descriptions, enum suggestions, and validation of types and
required fields while you edit.

## What this is

A Celigo CLI project is a directory tree of JSON files, one per resource
(flows, exports, imports, connections, and so on). No editor has built-in
knowledge of what fields those files support. This repo supplies that
knowledge:

- `.celigo/schemas/` - a JSON Schema per resource type, shared by every
  editor below
- `.vscode/settings.json` - maps each resource file to its schema for VS
  Code, Cursor, and Neovim users running neoconf.nvim (it imports
  `.vscode/settings.json` by default)
- `.zed/settings.json` - the same mapping in Zed's configuration format
- `scripts/sync.mjs` - regenerates most schemas from `celigo/ai`, see
  [Where the schemas come from](#where-the-schemas-come-from)

## How this fits with the CLI

This repo is not the Celigo CLI and does not replace `celigo lint`. The CLI
checks your files against Celigo's own published API specs and is the
authority. These schemas are a snapshot derived from the same specs, built so
your editor can help while you type.

For example, with `.celigo/schemas/connection.schema.json` mapped to
`connection.json`, your editor flags a missing `name` or `type` (the two
top-level required fields), suggests the valid property names and enum
values, and shows the field descriptions on hover. You still run `celigo lint`
or the CLI command itself before relying on a file. A static schema can't see
live account state, and it can lag behind the platform.

Unknown top-level properties are generally not flagged, because the schemas
mostly don't set `additionalProperties: false`. A misspelled field name will
not show an error, it just won't be suggested.

## Setup

Every Celigo CLI project needs its own copy of `.celigo/schemas/` plus the
config file or directory for whichever editor you use. Add them once, right
after you scaffold the project.

Clone this repo and copy the files into your project root.

```bash
git clone <this-repo-url> /tmp/celigo-cli-schemas
cp -r /tmp/celigo-cli-schemas/.celigo <path-to-your-project>/
cp -r /tmp/celigo-cli-schemas/.vscode <path-to-your-project>/
cp -r /tmp/celigo-cli-schemas/.zed <path-to-your-project>/
```

Copy `.celigo/schemas/` regardless of editor. Copy `.vscode/` and `.zed/`
only for the editors you use. `.vscode/` also covers Neovim users on
neoconf.nvim, see below.

The Celigo CLI also keeps its own global config in `~/.celigo/`. That is a
different folder. A project's schemas live in `<project>/.celigo/schemas/`.

### Neovim

Neovim has no built-in JSON language server and no project-local config file
convention the way VS Code and Zed do. What you get depends on your setup.

**With neoconf.nvim.** Its default config imports the project's
`.vscode/settings.json` (`import = { vscode = true }`) and passes the
`json.schemas` array on to `jsonls`, so copying `.vscode/` as shown above is
enough. Confirm your setup has not disabled the `vscode` import.

**Without neoconf.nvim.** Nothing loads project-local JSON settings for you,
so the mapping has to live in your own Neovim config. This is adapted from
the setup that was tested, a `~/.config/nvim/lsp/jsonls.lua` on Neovim 0.13
that also adds schemastore (this trimmed version was not run on its own). It needs
`vscode-json-language-server` on your `PATH`, for example from
`vscode-langservers-extracted`. It adds each project's own
`.celigo/schemas/` when it finds one, and does nothing otherwise:

```lua
-- { filename stem, legacy folder, schema file }
local celigo_resources = {
  { 'flow', 'flows', 'flow' },
  { 'export', 'exports', 'export' },
  { 'import', 'imports', 'import' },
  { 'connection', 'connections', 'connection' },
  { 'iclient', 'iclients', 'iclient' },
  { 'integration', 'integrations', 'integration' },
  { 'api', 'apis', 'api' },
  { 'tool', 'tools', 'tool' },
  { 'script', 'scripts', 'script' },
  { 'lookup-cache', 'lookup-caches', 'lookupcache' },
  { 'mcp-server', 'mcp-servers', 'mcp-server' },
  { 'mcp-oauth-provider', 'mcp-oauth-providers', 'mcp-oauth-provider' },
  { 'ai-agent', 'ai-agents', 'ai-agent' },
  { 'guardrail', 'guardrails', 'guardrail' },
  { 'edi-profile', 'edi-profiles', 'ediprofile' },
  { 'file-definition', 'file-definitions', 'filedefinition' },
  { 'stack', 'stacks', 'stack' },
  { 'async-helper', 'async-helpers', 'asynchelper' },
  { 'on-premise-agent', 'on-premise-agents', 'on-premise-agent' },
}

return {
  cmd = { 'vscode-json-language-server', '--stdio' },
  filetypes = { 'json', 'jsonc' },
  root_markers = { 'package.json', '.git' },
  settings = { json = { validate = { enable = true }, schemas = {} } },

  before_init = function(_, config)
    -- Look for .celigo/schemas, not just .celigo: ~/.celigo is the CLI's global
    -- config folder, and matching it would point jsonls at schemas that don't exist.
    local dir
    local d = config.root_dir or vim.uv.cwd()
    while d and not dir do
      if vim.uv.fs_stat(d .. '/.celigo/schemas') then
        dir = d .. '/.celigo/schemas/'
      end
      local parent = vim.fs.dirname(d)
      d = parent ~= d and parent or nil
    end
    if not dir then
      return
    end
    for _, r in ipairs(celigo_resources) do
      table.insert(config.settings.json.schemas, {
        fileMatch = { '**/' .. r[1] .. '.json', r[2] .. '/*.json' },
        url = vim.uri_from_fname(dir .. r[3] .. '.schema.json'),
      })
    end
  end,
}
```

After changing the file, run `:LspRestart jsonls` or reopen the JSON file. On
Neovim 0.10 and earlier the same `schemas` entries can be passed to
`require('lspconfig').jsonls.setup`.

### VS Code

If your project already has a `.vscode/settings.json` with other settings,
merge the `json.schemas` array into it instead of overwriting the file.

Open the project in VS Code and reload the window. Open any resource file (for
example `exports/My Export/export.json`) and confirm you get autocomplete on
`Ctrl+Space` / `Cmd+Space`.

### Cursor

Cursor is a VS Code fork and reads `.vscode/settings.json`, so copying
`.vscode/` is the expected setup.

### Zed

Zed does not read `.vscode/settings.json`. It reads schema associations
from `.zed/settings.json`, under
`lsp.json-language-server.settings.json.schemas`, which uses the same
`fileMatch` / `url` shape. If your project already has a `.zed/settings.json`,
merge the `schemas` array into it instead of overwriting the file.

Open the project in Zed, open any resource file, and confirm you get
completions and validation.

## Resource type mapping

Each entry in `.vscode/settings.json` and `.zed/settings.json` maps a
resource file to a schema, using the same mapping in both. Current CLI
versions (`celigo pull`) write each resource as `<type>/<name>/<file>.json`,
for example `exports/My Export/export.json` or
`integrations/My Integration/flows/My Flow/flow.json`. Each entry therefore
matches the filename anywhere in the tree (`**/export.json`). The older flat
layout (`exports/*.json`) is still matched too. `*.link.json` pointer files
are not matched.

The Folder column is the older flat-layout folder; the Filename column is what
current CLI versions write. The Source column says how each schema is
maintained, see the next section.

| Folder                 | Filename                  | Schema                           | Source       |
| ---------------------- | ------------------------- | -------------------------------- | ------------ |
| `flows/`               | `flow.json`               | `flow.schema.json`               | generated    |
| `exports/`             | `export.json`             | `export.schema.json`             | generated    |
| `imports/`             | `import.json`             | `import.schema.json`             | generated    |
| `connections/`         | `connection.json`         | `connection.schema.json`         | generated    |
| `iclients/`            | `iclient.json`            | `iclient.schema.json`            | generated    |
| `integrations/`        | `integration.json`        | `integration.schema.json`        | hand-kept    |
| `apis/`                | `api.json`                | `api.schema.json`                | generated    |
| `tools/`               | `tool.json`               | `tool.schema.json`               | generated    |
| `scripts/`             | `script.json`             | `script.schema.json`             | generated    |
| `lookup-caches/`       | `lookup-cache.json`       | `lookupcache.schema.json`        | generated    |
| `mcp-servers/`         | `mcp-server.json`         | `mcp-server.schema.json`         | generated    |
| `mcp-oauth-providers/` | `mcp-oauth-provider.json` | `mcp-oauth-provider.schema.json` | hand-kept    |
| `ai-agents/`           | `ai-agent.json`           | `ai-agent.schema.json`           | hand-kept    |
| `guardrails/`          | `guardrail.json`          | `guardrail.schema.json`          | hand-kept    |
| `edi-profiles/`        | `edi-profile.json`        | `ediprofile.schema.json`         | generated    |
| `file-definitions/`    | `file-definition.json`    | `filedefinition.schema.json`     | generated    |
| `stacks/`              | `stack.json`              | `stack.schema.json`              | hand-kept    |
| `async-helpers/`       | `async-helper.json`       | `asynchelper.schema.json`        | hand-kept    |
| `on-premise-agents/`   | `on-premise-agent.json`   | `on-premise-agent.schema.json`   | hand-kept    |

## Where the schemas come from

Celigo's API specs live in a private repository. Its public, documented
subset is mirrored in [celigo/ai](https://github.com/celigo/ai), as the YAML
under `skills/*/references/schemas/`. `scripts/sync.mjs` reads those files and
bundles the writable request schema of each resource, with everything it
references, into one standalone JSON Schema (draft-07) per resource type.
It converts `nullable` and `example` to their draft-07 forms and turns the
`x-enumDescriptions` text into per-value hints; other `x-` vendor keys are
dropped. The `celigo/ai` commit each sync was built from is recorded in
`.celigo/schemas/SOURCE.json`.

Seven schemas are hand-kept, because `celigo/ai` does not publish a matching
standalone request schema for them. They were not regenerated, and may lag
behind the platform: `integration`, `stack`, `asynchelper`,
`on-premise-agent`, `mcp-oauth-provider`, `ai-agent`, and `guardrail`. Where
`celigo/ai` documents a field for one of them, it has been added by hand, for
example `syncs` on `integration`.

Limits worth knowing:

- These are a snapshot of a public mirror, not a live copy of the platform.
  Newer fields or constraints can be missing until the next sync.
- They cover the writable fields of each resource. Fields the server sets on
  its own (`_id`, `createdAt`, `lastModified`, and similar) are not suggested.
- Conditional requirements are only validated where the source schema
  expresses them. Anything that depends on live account state is not checked.

## Adding or updating a schema

```bash
git clone https://github.com/celigo/ai /tmp/celigo-ai   # or `git pull` an existing clone
npm install
node scripts/sync.mjs /tmp/celigo-ai
git diff --stat .celigo/schemas                         # review before committing
```

The script also prints a drift report for the hand-kept schemas. It compares
their field names with the spec pack the Celigo CLI caches in
`~/.celigo/specs/`. That pack lists server-written fields as well as writable
ones, so the report is a list of candidates to review against the
`celigo/ai` documentation, not a list of fields to add.

To add a new resource type:

1. Add it to `SOURCES` in `scripts/sync.mjs` (or write the schema by hand in
   `.celigo/schemas/` and add it to `MANUAL`).
2. Add a matching `fileMatch` / `url` entry to `.vscode/settings.json` and
   `.zed/settings.json`. If you keep the Neovim config from the Neovim section
   in your own dotfiles, add the type to its resource list too.
3. Reload the editor to pick up the change.

## Credits and licensing

The schema content comes from the public
[celigo/ai](https://github.com/celigo/ai) repository (Celigo skills for AI
coding assistants), which is licensed under the MIT License, Copyright (c)
2026 Celigo, Inc. Its schema YAML in turn mirrors Celigo's API specifications.
This project would not exist without that work. The exact commit used is
recorded in `.celigo/schemas/SOURCE.json`.

Field names for the hand-kept schemas are cross-checked against the spec pack
bundled with the Celigo CLI.

Celigo names and products belong to Celigo, Inc. This project is not
affiliated with or endorsed by Celigo, Inc.
