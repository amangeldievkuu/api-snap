import type { Shape, ShapeDiff } from '../types.js';

function shapeType(shape: Shape): string {
  if (typeof shape === 'string') return shape;
  if (Array.isArray(shape)) return 'array';
  return 'object';
}

function isLeaf(shape: Shape): boolean {
  return typeof shape === 'string';
}

export function diffShapes(baseline: Shape, current: Shape, path: string = ''): ShapeDiff[] {
  const diffs: ShapeDiff[] = [];
  const baseType = shapeType(baseline);
  const currType = shapeType(current);

  // Both are leaf types (string identifiers)
  if (isLeaf(baseline) && isLeaf(current)) {
    if (baseline !== current) {
      diffs.push({
        path: path || '$',
        type: 'type_changed',
        breaking: true,
        old_type: baseline as string,
        new_type: current as string,
        detail: `Type changed from ${baseline} to ${current}`,
      });
    }
    return diffs;
  }

  // Type category changed (e.g. object became null, array became string)
  if (baseType !== currType) {
    diffs.push({
      path: path || '$',
      type: 'type_changed',
      breaking: true,
      old_type: baseType,
      new_type: currType,
      detail: `Type changed from ${baseType} to ${currType}`,
    });
    return diffs;
  }

  // Both arrays
  if (Array.isArray(baseline) && Array.isArray(current)) {
    // Both are Shape[] (non-empty array shapes)
    if (baseline.length > 0 && current.length > 0) {
      diffs.push(...diffShapes(baseline[0], current[0], `${path}[0]`));
    }
    return diffs;
  }

  // Both objects
  if (!isLeaf(baseline) && !isLeaf(current) && !Array.isArray(baseline) && !Array.isArray(current)) {
    const baseObj = baseline as Record<string, Shape>;
    const currObj = current as Record<string, Shape>;
    const allKeys = new Set([...Object.keys(baseObj), ...Object.keys(currObj)]);

    for (const key of allKeys) {
      const fieldPath = path ? `${path}.${key}` : key;

      if (!(key in baseObj)) {
        diffs.push({
          path: fieldPath,
          type: 'added',
          breaking: false,
          new_type: shapeType(currObj[key]),
          detail: `Field "${key}" was added (${shapeType(currObj[key])})`,
        });
      } else if (!(key in currObj)) {
        diffs.push({
          path: fieldPath,
          type: 'removed',
          breaking: true,
          old_type: shapeType(baseObj[key]),
          detail: `Field "${key}" was removed (was ${shapeType(baseObj[key])})`,
        });
      } else {
        diffs.push(...diffShapes(baseObj[key], currObj[key], fieldPath));
      }
    }
  }

  return diffs;
}
