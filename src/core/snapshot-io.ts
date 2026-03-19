import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join, normalize } from 'node:path';
import type { Snapshot, EndpointConfig } from '../types.js';

const SNAPSHOT_DIR = '.snapshots';

function getSnapshotDir(): string {
  return resolve(process.cwd(), SNAPSHOT_DIR);
}

function sanitizePath(pathStr: string): string {
  // Normalize to resolve ../ and ./ segments, then strip leading slashes
  const normalized = normalize(pathStr).replace(/^\/+/, '');
  // Replace any remaining slashes and non-safe chars with underscores
  return normalized.replace(/[/\\:*?"<>|.]+/g, '_').replace(/^_+|_+$/g, '');
}

export function snapshotFilename(endpoint: EndpointConfig): string {
  const pathPart = sanitizePath(endpoint.path);
  return `${endpoint.method}_${pathPart}.json`;
}

export function ensureSnapshotDir(): void {
  const dir = getSnapshotDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

export function saveSnapshot(endpoint: EndpointConfig, snapshot: Snapshot): string {
  ensureSnapshotDir();
  const filename = snapshotFilename(endpoint);
  const filePath = join(getSnapshotDir(), filename);
  writeFileSync(filePath, JSON.stringify(snapshot, null, 2) + '\n', 'utf-8');
  return filePath;
}

export function loadSnapshot(endpoint: EndpointConfig): Snapshot | null {
  const filename = snapshotFilename(endpoint);
  const filePath = join(getSnapshotDir(), filename);

  if (!existsSync(filePath)) return null;

  try {
    const raw = readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as Snapshot;
  } catch (err) {
    console.error(`Warning: Failed to read snapshot ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

export function loadSnapshotByName(name: string): Snapshot | null {
  const dir = getSnapshotDir();
  const [method, path] = name.split(' ', 2);
  if (!method || !path) return null;

  const pathPart = sanitizePath(path);
  const filename = `${method}_${pathPart}.json`;
  const filePath = join(dir, filename);

  if (!existsSync(filePath)) return null;

  try {
    const raw = readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as Snapshot;
  } catch (err) {
    console.error(`Warning: Failed to read snapshot ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}
