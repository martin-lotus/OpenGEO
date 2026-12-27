# Directory structure

The workspace uses stable English paths. Start from the repository root with
`npm run local`, or double-click `start-workbench.command` on macOS.

```text
apps/workbench/       Application package
  src/               Current application, colocated tests, and integrations
  docs/              Operations, acceptance records, and implementation notes
  .local/            Private databases, queues, and local backups (ignored)
  src/public/pages/  Workbench page scripts
  src/public/styles/ Section and responsive styles
  src/assets.mjs     Source order for the module and stylesheet served at startup
  dist/              Local legacy assets and generated output (ignored)
config/              Configuration guide and example; private settings ignored
data/                Seed data and historical import fixtures
resources/           Private knowledge Markdown and presentation materials (ignored)
docs/                Product requirements, repository guide, and this index
scripts/             Workspace maintenance checks
```

## Naming rules

- Use ASCII English directory and file names without spaces.
- Use lowercase kebab-case for first-party names, including Markdown documents.
- Retain conventional names such as `README.md`, `LICENSE`, `NOTICE.md`,
  `SKILL.md`, and third-party filenames required by upstream manifests.
- Keep business versions in metadata; the current implementation lives in `src/`.
- Do not rename historical database files merely to change a version label.
- Keep user-facing text and business content in their original language.
- Put new application files in `apps/workbench`, not in another version directory.

## Verification

Run `npm test` from the root for layout checks and application regression tests.
The retired V2 build and test harness remain available in Git history.
The layout check rejects non-ASCII names, whitespace, case collisions, and broken
local links in maintained documentation. Dependencies, immutable third-party
snapshots, archived evidence, and private runtime caches are outside that check.
