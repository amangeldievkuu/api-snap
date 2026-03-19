# api-snap

Catch API breaking changes without writing a single test.

`api-snap` hits your HTTP endpoints, extracts response "shapes" (types, not values), saves them as snapshots, and diffs against them on future runs to detect breaking API changes.

## Installation

```bash
npm install -g api-snap
# or
npx api-snap
```

## Quick Start

```bash
# 1. Generate a starter config
api-snap init

# 2. Edit api-snap.yml with your endpoints, then capture baselines
api-snap snap

# 3. Test for breaking changes anytime
api-snap test
```

## Config Reference: `api-snap.yml`

```yaml
base_url: http://localhost:3000

defaults:
  headers:
    Accept: application/json
  timeout: 5000            # ms per request
  max_response_time: 300   # ms threshold for --perf checks

environments:
  staging:
    base_url: https://staging.example.com
    headers:
      Authorization: "Bearer ${STAGING_TOKEN}"

endpoints:
  - method: GET
    path: /api/users
    description: List all users

  - method: POST
    path: /api/auth/login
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
  auto: true               # Replace UUIDs, timestamps, JWTs automatically
  paths:
    - "$.*.id"             # Scrub id on top-level array elements
    - "$..token"           # Scrub token anywhere in response
    - "$.users[*].email"   # Scrub email in users array
```

### Endpoint Options

| Field | Type | Description |
|-------|------|-------------|
| `method` | `GET\|POST\|PUT\|PATCH\|DELETE` | HTTP method (required) |
| `path` | string | URL path starting with `/` (required) |
| `description` | string | Human-readable label |
| `headers` | object | Per-endpoint headers (merged with defaults) |
| `body` | any | Request body for POST/PUT/PATCH |
| `params` | object | Query string parameters |
| `expect_status` | number | Expected status code (default: 200) |

### Environment Variables

Use `${VAR_NAME}` in any string value. api-snap resolves them from `process.env` at runtime.

## Commands

### `api-snap snap`

Capture baseline snapshots from live endpoints.

```
Options:
  --env <name>     Use a named environment
  -u, --update     Overwrite existing snapshots
  --config <path>  Custom config file path
```

### `api-snap test`

Test current responses against saved snapshots.

```
Options:
  --env <name>           Use a named environment
  --ci                   JSON output, no colors
  --strict               Treat ALL changes as failures
  --perf                 Check response time thresholds
  --fail-on <level>      breaking|all (default: breaking)
  --watch                Re-run on config file changes
  --config <path>        Custom config file path
```

**Exit codes:** `0` = all pass, `1` = failures detected.

### `api-snap init`

Generate a starter `api-snap.yml` and `.snapshots/` directory.

```
Options:
  --url <url>  Base URL for the API
```

### `api-snap diff <endpoint>`

Show a detailed diff for a single endpoint.

```bash
api-snap diff "GET /api/users"
```

## Example Output

**Passing test:**
```
✓ GET /api/users
✓ POST /api/auth/login
✓ GET /api/admin

✓ 3 passed
```

**Failing test with diff:**
```
✓ GET /api/users
✗ POST /api/auth/login
  - "role": <string>          # removed field (breaking)
  + "permissions": object     # added field (non-breaking)
  ~ "age": <string> → <integer>  # type changed (breaking)

✓ 1 passed  ✗ 1 failed
```

## CI Integration

### GitHub Actions

```yaml
name: API Snapshot Tests
on: [push, pull_request]

jobs:
  api-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm start &  # start your API server
      - run: npx api-snap test --ci
```

## How It Works

1. **Shape extraction** — Responses are converted to type shapes (`<string>`, `<integer>`, `<string:uuid>`, etc.) instead of comparing values
2. **Scrubbing** — Dynamic values (UUIDs, timestamps, JWTs) are normalized before shape extraction
3. **Diffing** — Shapes are compared structurally: added fields are non-breaking, removed fields and type changes are breaking

## License

MIT
