import pc from 'picocolors';
import type { ShapeDiff } from '../types.js';

export function renderDiffView(diffs: ShapeDiff[]): string {
  if (diffs.length === 0) {
    return pc.green('No changes detected.');
  }

  const lines: string[] = [];

  // Group by parent path
  const groups = new Map<string, ShapeDiff[]>();
  for (const d of diffs) {
    const parts = d.path.split('.');
    const parent = parts.length > 1 ? parts.slice(0, -1).join('.') : '$';
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent)!.push(d);
  }

  for (const [parent, groupDiffs] of groups) {
    if (parent !== '$') {
      lines.push(pc.dim(`in ${parent}:`));
    }

    for (const d of groupDiffs) {
      const field = d.path.split('.').pop() ?? d.path;

      switch (d.type) {
        case 'added':
          lines.push(pc.green(`  + "${field}": ${d.new_type}`));
          break;
        case 'removed':
          lines.push(pc.red(`  - "${field}": ${d.old_type}`));
          break;
        case 'type_changed':
          lines.push(pc.yellow(`  ~ "${field}": ${d.old_type} → ${d.new_type}`));
          break;
      }
    }
  }

  return lines.join('\n');
}
