import type { Shape } from '../types.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\//;

export function extractShape(value: unknown): Shape {
  if (value === null) return '<null>';
  if (value === undefined) return '<unknown>';

  if (typeof value === 'string') {
    if (UUID_RE.test(value)) return '<string:uuid>';
    if (ISO_DATE_RE.test(value)) return '<string:iso-date>';
    if (EMAIL_RE.test(value)) return '<string:email>';
    if (URL_RE.test(value)) return '<string:url>';
    return '<string>';
  }

  if (typeof value === 'number') {
    return Number.isInteger(value) ? '<integer>' : '<number>';
  }

  if (typeof value === 'boolean') return '<boolean>';

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return [extractShape(value[0])];
  }

  if (typeof value === 'object') {
    const shape: Record<string, Shape> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      shape[key] = extractShape(val);
    }
    return shape;
  }

  return '<unknown>';
}
