Build a TypeScript CLI tool called "api-snap" — a zero-test-code API snapshot testing tool. It hits HTTP endpoints defined in a YAML config, extracts response "shapes" (types, not values), saves them as snapshot files, and diffs against them on future runs to catch breaking API changes.

## Project Setup

- Initialize with `npm init -y`
- Use TypeScript with strict mode, ESM output (`"type": "module"` in package.json)
- Build tool: `tsup` (bundle src/index.ts → dist/index.js, format: esm, with dts)
- Test runner: `vitest`
- Add shebang `#!/usr/bin/env node` to the entry point
- Set `"bin": { "api-snap": "./dist/index.js" }` in package.json
- Runtime dependencies: `commander`, `yaml`, `zod`, `picocolors`, `cli-table3`
- Dev dependencies: `tsup`, `typescript`, `vitest`, `@types/node`

## Folder Structure

```
api-snap/
├── src/
│   ├── index.ts              # CLI entry point with commander
│   ├── commands/
│   │   ├── snap.ts           # Capture snapshots from live endpoints
│   │   ├── test.ts           # Test current responses against saved snapshots
│   │   ├── init.ts           # Generate starter api-snap.yml
│   │   └── diff.ts           # Show detailed diff for a single endpoint
│   ├── core/
│   │   ├── config.ts         # Parse and validate api-snap.yml with Zod
│   │   ├── requester.ts      # Parallel HTTP client using native fetch/undici
│   │   ├── shaper.ts         # Extract type-shape from JSON responses
│   │   ├── scrubber.ts       # Remove dynamic values (UUIDs, timestamps, JWTs)
│   │   ├── differ.ts         # Deep diff two shapes, classify breaking vs non-breaking
│   │   ├── snapshot-io.ts    # Read/write .snapshots/*.json files
│   │   └── env.ts            # Interpolate ${VAR} references from process.env
│   ├── ui/
│   │   ├── reporter.ts       # Terminal output (colored tables, summaries)
│   │   └── diff-view.ts      # Render shape diffs with +/- coloring
│   └── types.ts              # Shared type definitions
├── tests/
│   ├── shaper.test.ts
│   ├── scrubber.test.ts
│   ├── differ.test.ts
│   └── config.test.ts
├── package.json
├── tsconfig.json
└── README.md
```

## Config File: api-snap.yml

The user creates this file to define their API endpoints. Here's the full schema:

```yaml
base_url: http://localhost:3000

defaults:
  headers:
    Accept: application/json
  timeout: 5000
  max_response_time: 300

environments:
  staging:
    base_url: https://staging.example.com
    headers:
      Authorization: "Bearer ${STAGING_TOKEN}"

endpoints:
  - method: GET
    path: /api/users
    description: List all users

  - method: GET
    path: /api/users/1
    description: Get single user

  - method: POST
    path: /api/auth/login
    description: Login
    headers:
      Content-Type: application/json
    body:
      email: test@example.com
      password: testpass

  - method: GET
    path: /api/admin
    headers:
      Authorization: "Bearer ${AUTH_TOKEN}"
    expect_status: 401

scrub:
  auto: true
  paths:
    - "$.*.id"
    - "$.*.created_at"
    - "$.*.updated_at"
    - "$..token"
```

## Zod Config Schema (src/core/config.ts)

Validate the YAML config with Zod. The schema should cover:
- `base_url`: required string URL
- `defaults`: optional object with `headers`, `timeout`, `max_response_time`
- `environments`: optional record of named environment overrides (each can override `base_url` and `headers`)
- `endpoints`: array of endpoint objects, each with:
  - `method`: enum of GET, POST, PUT, PATCH, DELETE
  - `path`: string starting with /
  - `description`: optional string
  - `headers`: optional record
  - `body`: optional any (for POST/PUT/PATCH)
  - `params`: optional record (query params)
  - `expect_status`: optional number (default 200)
- `scrub`: optional object with `auto` boolean and `paths` string array

Support `${ENV_VAR}` interpolation in any string value before Zod validation. Implement this in `src/core/env.ts` — recursively walk the parsed YAML object and replace `${...}` patterns with `process.env` values. Throw a clear error if a referenced env var is missing.

## Shape Extractor (src/core/shaper.ts)

This is the most important module. Given any JSON value, return a "shape" that represents its type structure, not its values:

```typescript
type Shape =
  | '<string>' | '<string:uuid>' | '<string:email>' | '<string:url>' | '<string:iso-date>'
  | '<number>' | '<integer>'
  | '<boolean>'
  | '<null>'
  | '<unknown>'
  | '[]'           // empty array
  | Shape[]        // array with element shape
  | Record<string, Shape>;  // object with key shapes

function extractShape(value: unknown): Shape
```

Rules:
- `null` → `'<null>'`
- `string` → detect sub-types first:
  - UUID regex (`/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`) → `'<string:uuid>'`
  - ISO date regex (`/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/) → `'<string:iso-date>'`
  - Email regex → `'<string:email>'`
  - URL regex (`/^https?:\/\//) → `'<string:url>'`
  - Otherwise → `'<string>'`
- `number` → `Number.isInteger(value) ? '<integer>' : '<number>'`
- `boolean` → `'<boolean>'`
- `array` → if empty return `'[]'`, otherwise return `[extractShape(value[0])]` (shape of first element as representative)
- `object` → recurse into each key-value pair, return `Record<string, Shape>`

Write thorough tests in `tests/shaper.test.ts` covering: primitives, nested objects, arrays of objects, empty arrays, mixed types, sub-type detection (UUID, email, dates, URLs), and null values.

## Scrubber (src/core/scrubber.ts)

Before extracting shapes, scrub dynamic values from the raw JSON response:

```typescript
function scrub(data: unknown, config: ScrubConfig): unknown
```

Two modes:
1. **Auto mode** (`scrub.auto: true`): Recursively walk the object and replace:
   - UUID-shaped strings → `"__UUID__"`
   - ISO timestamp strings → `"__TIMESTAMP__"`
   - JWT-shaped strings (`eyJ...`) → `"__JWT__"`
   - Strings that look like MongoDB ObjectIDs (24 hex chars) → `"__OBJECTID__"`

2. **Path mode** (`scrub.paths`): Support simple JSONPath-like patterns:
   - `"$.*.id"` — scrub `id` field on any top-level array element
   - `"$..token"` — scrub `token` field anywhere in the tree (recursive descent)
   - `"$.users[*].email"` — scrub email in users array

Scrubbed values get replaced with a placeholder (`"__SCRUBBED__"`) so the shape extractor still sees them as strings.

Write tests covering auto-detection of UUIDs, timestamps, JWTs, and manual path scrubbing.

## Differ (src/core/differ.ts)

Compare two shapes and produce a structured diff:

```typescript
interface ShapeDiff {
  path: string;          // e.g. "users[0].phone"
  type: 'added' | 'removed' | 'type_changed';
  breaking: boolean;
  old_type?: string;
  new_type?: string;
  detail: string;        // human-readable description
}

function diffShapes(baseline: Shape, current: Shape, path?: string): ShapeDiff[]
```

Classification rules:
- Field added to an object → `added`, `breaking: false` (backward compatible)
- Field removed from an object → `removed`, `breaking: true`
- Type changed (e.g. `<string>` → `<integer>`) → `type_changed`, `breaking: true`
- Array element shape changed → recurse, prefix path with `[0]`
- Object became null or vice versa → `type_changed`, `breaking: true`

Write tests covering: no changes, added field, removed field, type changes, nested changes, array element changes.

## Snapshot IO (src/core/snapshot-io.ts)

Save and load snapshot files from `.snapshots/` directory:

```typescript
interface Snapshot {
  _meta: {
    endpoint: string;       // "GET /api/users"
    status: number;
    captured_at: string;    // ISO timestamp
    response_time_ms: number;
    content_type: string;
  };
  shape: Shape;
  headers: Record<string, string>;  // selected response headers
}
```

- File naming: `METHOD_path_segments.json` (e.g. `GET_api_users.json`, `POST_api_auth_login.json`). Replace `/` with `_`, strip leading slash.
- Create `.snapshots/` directory if it doesn't exist.
- Pretty-print JSON with 2-space indentation for readable git diffs.

## HTTP Requester (src/core/requester.ts)

```typescript
interface RequestResult {
  endpoint: EndpointConfig;
  status: number;
  headers: Record<string, string>;
  body: unknown;           // parsed JSON
  response_time_ms: number;
  error?: string;
}

async function executeRequests(
  endpoints: EndpointConfig[],
  config: ResolvedConfig,
  options: { concurrency?: number }
): Promise<RequestResult[]>
```

- Use native `fetch` (Node 18+) or `undici`
- Parallel execution with configurable concurrency (default: 5, use a simple semaphore pattern)
- Merge default headers with per-endpoint headers
- Serialize `body` as JSON for POST/PUT/PATCH
- Append `params` as query string
- Measure response time with `performance.now()`
- Catch network errors gracefully, return them as `error` field

## CLI Commands

### `api-snap snap` (src/commands/snap.ts)

1. Load and validate `api-snap.yml`
2. Interpolate env vars
3. Execute all requests in parallel
4. For each response: scrub → extract shape → save snapshot to `.snapshots/`
5. Print summary table with endpoint, status, response time, and file path
6. Flags:
   - `--env <name>`: use a named environment
   - `--update` or `-u`: overwrite existing snapshots
   - `--config <path>`: custom config file path

### `api-snap test` (src/commands/test.ts)

1. Load config and existing snapshots
2. Execute all requests
3. For each response: scrub → extract shape → diff against saved snapshot
4. Also check:
   - Status code matches snapshot's `_meta.status` (or `expect_status` from config)
   - Response time vs `max_response_time` threshold (if `--perf` flag)
5. Print results: ✓ for pass, ✗ for fail with inline diff
6. Exit with code 0 if all pass, 1 if any fail
7. Flags:
   - `--env <name>`: use named environment
   - `--ci`: JSON output to stdout, no colors, machine-readable
   - `--strict`: treat ALL changes (including additions) as failures
   - `--perf`: include response time threshold checks
   - `--fail-on <breaking|all>`: control what counts as failure (default: breaking)
   - `--watch`: re-run on api-snap.yml changes (use `fs.watch`)

### `api-snap init` (src/commands/init.ts)

1. Check if `api-snap.yml` already exists, confirm overwrite
2. Ask for base_url via stdin prompt (or accept `--url` flag)
3. Check if an `openapi.json` or `openapi.yaml` exists in the project, offer to auto-discover endpoints from it
4. Generate a starter `api-snap.yml` with sensible defaults
5. Create `.snapshots/` directory
6. Print next-steps instructions

### `api-snap diff <endpoint>` (src/commands/diff.ts)

1. Takes an endpoint identifier like `"GET /api/users"` as argument
2. Loads the saved snapshot for that endpoint
3. Makes a fresh request
4. Scrubs, extracts shape, diffs
5. Prints a detailed colored diff showing every field change

## Terminal UI (src/ui/)

### reporter.ts
- Use `picocolors` for green (pass), red (fail), yellow (warning) coloring
- Use `cli-table3` for aligned tables
- Summary line at the end: `✓ 5 passed  ✗ 2 failed  ⚠ 1 warning`
- In `--ci` mode: output pure JSON array of results, no colors, no tables

### diff-view.ts
- Render shape diffs similar to git diff:
  - `+ "phone": <string>` in green (added field)
  - `- "role": <string>` in red (removed field)
  - `~ "age": <string> → <integer>` in yellow (type changed)
- Indent nested paths properly
- Show path context (e.g. `in users[0]:`)

## Entry Point (src/index.ts)

```typescript
#!/usr/bin/env node
import { Command } from 'commander';
import { snapCommand } from './commands/snap.js';
import { testCommand } from './commands/test.js';
import { initCommand } from './commands/init.js';
import { diffCommand } from './commands/diff.js';

const program = new Command();

program
  .name('api-snap')
  .description('Snapshot testing for APIs — catch breaking changes without writing tests')
  .version('0.1.0');

program.addCommand(snapCommand);
program.addCommand(testCommand);
program.addCommand(initCommand);
program.addCommand(diffCommand);

program.parse();
```

Each command should be exported as a `Command` instance from its respective file.

## Tests

Write comprehensive vitest tests for the core modules:

### tests/shaper.test.ts
- Test primitive types: string, number, integer, boolean, null
- Test sub-type detection: UUID, email, ISO date, URL
- Test nested objects (2-3 levels deep)
- Test arrays of objects, empty arrays
- Test mixed content

### tests/scrubber.test.ts
- Test auto-scrub: UUIDs get replaced, timestamps get replaced, JWTs get replaced
- Test that non-dynamic strings are left untouched
- Test path-based scrubbing: `$.*.id`, `$..token`
- Test deeply nested scrubbing

### tests/differ.test.ts
- Test identical shapes → empty diff
- Test added field → non-breaking change
- Test removed field → breaking change
- Test type change → breaking change
- Test nested field changes
- Test array element shape changes
- Test status code changes

### tests/config.test.ts
- Test valid config parsing
- Test env var interpolation
- Test missing required fields
- Test invalid endpoint methods

## README.md

Write a clear README with:
- One-line description: "Catch API breaking changes without writing a single test."
- Installation: `npm install -g api-snap` or `npx api-snap`
- Quick start: 3 steps (init → snap → test)
- Full config reference with all options explained
- Example output showing a passing test and a failing test with diff
- CI integration section with GitHub Action YAML example
- Flags reference for all commands
- MIT license

## Important Implementation Notes

- All file paths should use `path.resolve` relative to `process.cwd()`
- Default snapshot directory: `.snapshots/` in project root
- Default config file: `api-snap.yml` in project root
- Handle non-JSON responses gracefully (log a warning, skip shape extraction)
- If a snapshot doesn't exist for an endpoint during `test`, treat it as a warning "no baseline" not an error
- The `--ci` JSON output format should be an array of objects: `{ endpoint, status, passed, diffs, response_time_ms }`
- Make sure the CLI works when run via `npx api-snap` (shebang + bin config)
- Use `process.exit(1)` in test command when there are breaking changes
- All async operations should have proper error handling with user-friendly messages

Build every file, make sure `npm run build` works, and make sure `npm test` passes with all tests green.
