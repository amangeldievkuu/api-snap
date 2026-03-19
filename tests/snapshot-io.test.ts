import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { snapshotFilename, saveSnapshot, loadSnapshot, loadSnapshotByName, ensureSnapshotDir } from '../src/core/snapshot-io.js';
import type { EndpointConfig, Snapshot } from '../src/types.js';

const TEST_DIR = '/tmp/api-snap-test-snapshots';

function makeEndpoint(overrides: Partial<EndpointConfig> = {}): EndpointConfig {
  return {
    method: 'GET',
    path: '/api/users',
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    _meta: {
      endpoint: 'GET /api/users',
      status: 200,
      captured_at: '2024-01-01T00:00:00Z',
      response_time_ms: 100,
      content_type: 'application/json',
    },
    shape: { id: '<integer>', name: '<string>' },
    headers: { 'content-type': 'application/json' },
    ...overrides,
  };
}

describe('snapshotFilename', () => {
  it('generates correct filename for simple path', () => {
    expect(snapshotFilename(makeEndpoint())).toBe('GET_api_users.json');
  });

  it('generates correct filename for nested path', () => {
    const endpoint = makeEndpoint({ path: '/api/users/123/posts' });
    expect(snapshotFilename(endpoint)).toBe('GET_api_users_123_posts.json');
  });

  it('handles different methods', () => {
    expect(snapshotFilename(makeEndpoint({ method: 'POST' }))).toBe('POST_api_users.json');
    expect(snapshotFilename(makeEndpoint({ method: 'DELETE' }))).toBe('DELETE_api_users.json');
  });

  it('sanitizes path traversal attempts', () => {
    const endpoint = makeEndpoint({ path: '/api/../admin' });
    const filename = snapshotFilename(endpoint);
    expect(filename).not.toContain('..');
  });

  it('handles root path', () => {
    const endpoint = makeEndpoint({ path: '/' });
    const filename = snapshotFilename(endpoint);
    expect(filename).toMatch(/^GET_.*\.json$/);
  });
});

describe('saveSnapshot and loadSnapshot', () => {
  const originalCwd = process.cwd;

  beforeEach(() => {
    process.cwd = () => TEST_DIR;
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    process.cwd = originalCwd;
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
  });

  it('creates .snapshots dir if missing', () => {
    ensureSnapshotDir();
    expect(existsSync(join(TEST_DIR, '.snapshots'))).toBe(true);
  });

  it('saves and loads snapshot roundtrip', () => {
    const endpoint = makeEndpoint();
    const snapshot = makeSnapshot();

    saveSnapshot(endpoint, snapshot);
    const loaded = loadSnapshot(endpoint);

    expect(loaded).toEqual(snapshot);
  });

  it('saves valid JSON', () => {
    const endpoint = makeEndpoint();
    const snapshot = makeSnapshot();
    const filePath = saveSnapshot(endpoint, snapshot);

    const raw = readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    expect(parsed._meta.endpoint).toBe('GET /api/users');
  });

  it('returns null for missing snapshot', () => {
    ensureSnapshotDir();
    const result = loadSnapshot(makeEndpoint({ path: '/nonexistent' }));
    expect(result).toBeNull();
  });

  it('returns null for corrupted snapshot file', () => {
    ensureSnapshotDir();
    const snapshotDir = join(TEST_DIR, '.snapshots');
    const filename = snapshotFilename(makeEndpoint());
    writeFileSync(join(snapshotDir, filename), 'not valid json!!!', 'utf-8');

    const result = loadSnapshot(makeEndpoint());
    expect(result).toBeNull();
  });

  it('overwrites existing snapshot', () => {
    const endpoint = makeEndpoint();
    const snap1 = makeSnapshot({ _meta: { ...makeSnapshot()._meta, status: 200 } });
    const snap2 = makeSnapshot({ _meta: { ...makeSnapshot()._meta, status: 201 } });

    saveSnapshot(endpoint, snap1);
    saveSnapshot(endpoint, snap2);

    const loaded = loadSnapshot(endpoint);
    expect(loaded?._meta.status).toBe(201);
  });
});

describe('loadSnapshotByName', () => {
  const originalCwd = process.cwd;

  beforeEach(() => {
    process.cwd = () => TEST_DIR;
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    process.cwd = originalCwd;
    if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
  });

  it('loads snapshot by "METHOD /path" string', () => {
    const endpoint = makeEndpoint();
    const snapshot = makeSnapshot();
    saveSnapshot(endpoint, snapshot);

    const loaded = loadSnapshotByName('GET /api/users');
    expect(loaded).toEqual(snapshot);
  });

  it('returns null for invalid name format', () => {
    expect(loadSnapshotByName('')).toBeNull();
    expect(loadSnapshotByName('invalid')).toBeNull();
  });

  it('returns null for non-existent snapshot', () => {
    ensureSnapshotDir();
    expect(loadSnapshotByName('GET /api/nonexistent')).toBeNull();
  });
});
