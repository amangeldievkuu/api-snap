import type { ScrubConfig } from '../types.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const OBJECTID_RE = /^[0-9a-f]{24}$/i;

function autoScrub(data: unknown): unknown {
  if (typeof data === 'string') {
    if (UUID_RE.test(data)) return '__UUID__';
    if (ISO_DATE_RE.test(data)) return '__TIMESTAMP__';
    if (JWT_RE.test(data)) return '__JWT__';
    if (OBJECTID_RE.test(data)) return '__OBJECTID__';
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => autoScrub(item));
  }

  if (data !== null && typeof data === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      result[key] = autoScrub(value);
    }
    return result;
  }

  return data;
}

function scrubByPath(data: unknown, pattern: string): unknown {
  const parts = parsePathPattern(pattern);
  return applyScrubPath(data, parts);
}

interface PathSegment {
  type: 'root' | 'wildcard' | 'recursive' | 'arrayWildcard' | 'key';
  key?: string;
}

function parsePathPattern(pattern: string): PathSegment[] {
  const segments: PathSegment[] = [];

  // Remove leading $
  let path = pattern.startsWith('$') ? pattern.slice(1) : pattern;

  while (path.length > 0) {
    if (path.startsWith('..')) {
      segments.push({ type: 'recursive' });
      path = path.slice(2);
      // After .., consume the key name directly (no leading dot)
      const keyMatch = path.match(/^([^.[]+)/);
      if (keyMatch) {
        segments.push({ type: 'key', key: keyMatch[1] });
        path = path.slice(keyMatch[1].length);
      }
    } else if (path.startsWith('.*.') || (path.startsWith('.*') && path.length === 2)) {
      segments.push({ type: 'wildcard' });
      path = path.slice(2);
    } else if (path.startsWith('.')) {
      path = path.slice(1);
      const keyMatch = path.match(/^([^.[]+)/);
      if (keyMatch) {
        const key = keyMatch[1];
        path = path.slice(key.length);
        if (path.startsWith('[*]')) {
          segments.push({ type: 'key', key });
          segments.push({ type: 'arrayWildcard' });
          path = path.slice(3);
        } else {
          segments.push({ type: 'key', key });
        }
      }
    } else if (path.startsWith('[*]')) {
      segments.push({ type: 'arrayWildcard' });
      path = path.slice(3);
    } else {
      break;
    }
  }

  return segments;
}

function applyScrubPath(data: unknown, segments: PathSegment[]): unknown {
  if (segments.length === 0) return '__SCRUBBED__';

  const [current, ...rest] = segments;

  if (data === null || data === undefined) return data;

  if (current.type === 'recursive') {
    // $..key — scrub 'key' anywhere in the tree
    return recursiveScrub(data, rest);
  }

  if (current.type === 'wildcard') {
    // $.* — iterate over all children (array or object)
    if (Array.isArray(data)) {
      return data.map((item) => applyScrubPath(item, rest));
    }
    if (typeof data === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        result[key] = applyScrubPath(value, rest);
      }
      return result;
    }
    return data;
  }

  if (current.type === 'arrayWildcard') {
    if (Array.isArray(data)) {
      return data.map((item) => applyScrubPath(item, rest));
    }
    return data;
  }

  if (current.type === 'key') {
    if (typeof data === 'object' && !Array.isArray(data) && data !== null) {
      const obj = data as Record<string, unknown>;
      if (rest.length === 0 && current.key! in obj) {
        return { ...obj, [current.key!]: '__SCRUBBED__' };
      }
      if (rest.length > 0 && current.key! in obj) {
        return { ...obj, [current.key!]: applyScrubPath(obj[current.key!], rest) };
      }
    }
    return data;
  }

  return data;
}

function recursiveScrub(data: unknown, segments: PathSegment[]): unknown {
  if (data === null || data === undefined) return data;

  if (segments.length === 1 && segments[0].type === 'key') {
    const targetKey = segments[0].key!;

    if (typeof data === 'object' && !Array.isArray(data)) {
      const obj = { ...(data as Record<string, unknown>) };
      if (targetKey in obj) {
        obj[targetKey] = '__SCRUBBED__';
      }
      for (const [key, value] of Object.entries(obj)) {
        if (key !== targetKey) {
          obj[key] = recursiveScrub(value, segments);
        }
      }
      return obj;
    }

    if (Array.isArray(data)) {
      return data.map((item) => recursiveScrub(item, segments));
    }
  }

  return data;
}

export function scrub(data: unknown, config: ScrubConfig): unknown {
  let result = data;

  if (config.auto) {
    result = autoScrub(result);
  }

  if (config.paths) {
    for (const pattern of config.paths) {
      result = scrubByPath(result, pattern);
    }
  }

  return result;
}
