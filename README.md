# Celigo CLI Schemas

![Neovim showing inline validation and autocomplete from a Celigo CLI schema](assets/neovim-screenshot.png)

**NOTE:** This is an unaffiliated, personally maintained project. It is not
a Celigo product, is not endorsed by Celigo, and is not covered by Celigo
support.

JSON Schemas and editor configuration for Celigo CLI projects, covering
Neovim, VS Code, Cursor, and Zed. Drop these into any Celigo CLI project and
you get autocompletion, inline validation, and hover documentation for every
resource type while editing JSON files.

## What this is

A Celigo CLI project is a directory tree of JSON files, one per resource
(flows, exports, imports, connections, and so on). No editor has built-in
knowledge of what fields those files support. This repo supplies that
knowledge:

- `.celigo/schemas/` - a JSON Schema per resource type, shared by every
  editor below
- `.vscode/settings.json` - maps each resource folder to its schema for VS
  Code, Cursor, and Neovim users running neoconf.nvim (it imports
  `.vscode/settings.json` automatically)
- `.zed/settings.json` - the same mapping in Zed's configuration format

Once the relevant editor config is in place, you get validation as you type
and autocomplete for every property the schema defines.

## How this fits with the CLI

This repo is not the Celigo CLI and does not replace `celigo lint`, it only
makes the JSON files you hand to the CLI easier to write correctly in the
first place.

Say you are creating a connection by hand and run:

```bash
celigo connections create -f connection.json
```

The CLI checks the body before sending it and reports back what is missing
or wrong, for example a required field like `type`, or credential fields a
connector's own form expects. Without schema support in your editor, finding
out what's missing means reading that error, then cross-checking the API
docs to figure out the right field name and shape, then editing the file and
running the command again.

With `.celigo/schemas/connection.schema.json` wired into your editor, the
same information shows up while you type `connection.json`, before you ever
run the command: your editor flags a missing required field (`name` and
`type` are required at the top level) and autocompletes the valid property
names and enum values for the fields that exist. You still run the CLI
command to actually create the resource and catch anything the static
schema can't express (connector-specific conditional requirements, live
account state), but most of the back-and-forth of "what field am I missing"
is resolved before you hit enter.

## Setup

Every new Celigo CLI project needs its own copy of `.celigo/schemas/` plus
the config file or directory for whichever editor your team uses. Add them
once, right after you scaffold the project.

Clone this repo and copy the files into your project root.

```bash
git clone <this-repo-url> /tmp/celigo-cli-schemas
cp -r /tmp/celigo-cli-schemas/.celigo <path-to-your-project>/
cp -r /tmp/celigo-cli-schemas/.vscode <path-to-your-project>/
cp -r /tmp/celigo-cli-schemas/.zed <path-to-your-project>/
```

Copy `.celigo/schemas/` regardless of editor. Copy `.vscode/` and `.zed/`
only for the editors your team actually uses, there is no harm in keeping
both. `.vscode/` also covers Neovim users on neoconf.nvim, see below.

### Neovim

Neovim has no built-in JSON language server and no single config file
convention the way VS Code and Zed do. What you get depends on your setup.

If your Neovim config uses [neoconf.nvim](https://github.com/folke/neoconf.nvim) to manage project-local
LSP settings, you do not need a separate file. neoconf.nvim ships with
`import = { vscode = true }` enabled by default, it reads the project's
`.vscode/settings.json` on its own and feeds the `json.schemas` array to
`jsonls`, the same JSON language server VS Code and Zed use under the hood.
Copying `.vscode/` as shown above is enough, confirm your neoconf.nvim setup
has not disabled the `vscode` import.

If you are not running neoconf.nvim, there is no repo file to drop in, the
mapping has to live in your own Neovim config since nothing auto-loads
project-local JSON files. Which API you use depends on your Neovim version.

**Neovim 0.11 and later** (including 0.12) configure LSP servers natively
with `vim.lsp.config()` and `vim.lsp.enable()`. The old
`require("lspconfig").jsonls.setup({...})` pattern is deprecated,
`nvim-lspconfig` now only supplies the server definitions that this native
API consumes. Add this to your config once, it applies to every Celigo CLI
project that follows this folder layout:

```lua
vim.lsp.config("jsonls", {
  settings = {
    json = {
      schemas = {
        {
          fileMatch = { "flows/*.json" },
          url = vim.fn.getcwd() .. "/.celigo/schemas/flow.schema.json",
        },
        {
          fileMatch = { "exports/*.json" },
          url = vim.fn.getcwd() .. "/.celigo/schemas/export.schema.json",
        },
        -- add the remaining resource types from the Resource type
        -- mapping table below
      },
    },
  },
})

vim.lsp.enable("jsonls")
```

**Neovim 0.10 and earlier** still use `nvim-lspconfig`'s `setup()` function:

```lua
require("lspconfig").jsonls.setup({
  settings = {
    json = {
      schemas = {
        {
          fileMatch = { "flows/*.json" },
          url = vim.fn.getcwd() .. "/.celigo/schemas/flow.schema.json",
        },
        {
          fileMatch = { "exports/*.json" },
          url = vim.fn.getcwd() .. "/.celigo/schemas/export.schema.json",
        },
        -- add the remaining resource types from the Resource type
        -- mapping table below
      },
    },
  },
})
```

`vim.fn.getcwd()` resolves against whichever project you open Neovim in, so
either snippet works across all of your Celigo CLI projects as long as each
one has `.celigo/schemas/` in place.

### VS Code

If your project already has a `.vscode/settings.json` with other settings,
merge the `json.schemas` array into it instead of overwriting the file.

Open the project in VS Code and reload the window. Open any file under a
mapped folder (for example `flows/my-flow.json`) and confirm you get
autocomplete on `Ctrl+Space` / `Cmd+Space`.

### Cursor

Cursor is a VS Code fork and reads the same `.vscode/settings.json`
natively. No separate configuration is needed, copying `.vscode/` is
sufficient.

### Zed

Zed does not read `.vscode/settings.json`. It reads schema associations
from `.zed/settings.json`, under
`lsp.json-language-server.settings.json.schemas`, which uses the same
`fileMatch` / `url` shape. If your project already has a `.zed/settings.json`,
merge the `schemas` array into it instead of overwriting the file.

Open the project in Zed, open any file under a mapped folder, and confirm
you get completions and validation.

## Resource type mapping

Each entry in `.vscode/settings.json` and `.zed/settings.json` maps a
resource file to a schema, using the same mapping in both. Current CLI
versions (`celigo pull`) write each resource as `<type>/<name>/<file>.json`,
for example `exports/My Export/export.json` or
`integrations/My Integration/flows/My Flow/flow.json`. Each entry therefore
matches the filename anywhere in the tree (`**/export.json`). The legacy flat
layout (`exports/*.json`) is still matched too. `*.link.json` pointer files
are not matched.

The Folder column is the legacy folder; the Filename column is what current
CLI versions write. Neovim snippets above can use either pattern.

| Folder                 | Filename                  | Schema                           |
| ---------------------- | ------------------------- | -------------------------------- |
| `flows/`               | `flow.json`               | `flow.schema.json`               |
| `exports/`             | `export.json`             | `export.schema.json`             |
| `imports/`             | `import.json`             | `import.schema.json`             |
| `connections/`         | `connection.json`         | `connection.schema.json`         |
| `iclients/`            | `iclient.json`            | `iclient.schema.json`            |
| `integrations/`        | `integration.json`        | `integration.schema.json`        |
| `apis/`                | `api.json`                | `api.schema.json`                |
| `tools/`               | `tool.json`               | `tool.schema.json`               |
| `scripts/`             | `script.json`             | `script.schema.json`             |
| `lookup-caches/`       | `lookup-cache.json`       | `lookupcache.schema.json`        |
| `mcp-servers/`         | `mcp-server.json`         | `mcp-server.schema.json`         |
| `mcp-oauth-providers/` | `mcp-oauth-provider.json` | `mcp-oauth-provider.schema.json` |
| `ai-agents/`           | `ai-agent.json`           | `ai-agent.schema.json`           |
| `guardrails/`          | `guardrail.json`          | `guardrail.schema.json`          |
| `edi-profiles/`        | `edi-profile.json`        | `ediprofile.schema.json`         |
| `file-definitions/`    | `file-definition.json`    | `filedefinition.schema.json`     |
| `stacks/`              | `stack.json`              | `stack.schema.json`              |
| `async-helpers/`       | `async-helper.json`       | `asynchelper.schema.json`        |
| `on-premise-agents/`   | `on-premise-agent.json`   | `on-premise-agent.schema.json`   |

## Adding or updating a schema

Most schemas are generated, not hand-edited. They come from the public
[celigo/ai](https://github.com/celigo/ai) skill YAML (`skills/*/references/schemas/`),
which mirrors Celigo's API specs. The commit each sync was built from is
recorded in `.celigo/schemas/SOURCE.json`.

```bash
git clone https://github.com/celigo/ai /tmp/celigo-ai   # or `git pull` an existing clone
npm install
node scripts/sync.mjs /tmp/celigo-ai
git diff --stat .celigo/schemas                         # review before committing
```

The script prints a drift report for the hand-maintained schemas
(`integration`, `stack`, `asynchelper`, `on-premise-agent`,
`mcp-oauth-provider`, `ai-agent`, `guardrail`), which have no public source.
It compares their field names with the CLI's own spec pack in
`~/.celigo/specs/`. Fields beginning with `_` or ending in `At` are
server-written and are not expected in the schemas.

To add a new resource type:

1. Add it to `SOURCES` in `scripts/sync.mjs` (or edit the hand-maintained file
   in `.celigo/schemas/` and add it to `MANUAL`).
2. Add a matching `fileMatch` / `url` entry to `.vscode/settings.json` and
   `.zed/settings.json` if it is a new resource type. If you maintain the
   plain `nvim-lspconfig` snippet from the Neovim section in your own
   dotfiles, update it too.
3. Reload the editor to pick up the change.

## Source

[Celigo CLI skills](https://github.com/celigo/ai)
