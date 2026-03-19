import { describe, it, expect } from 'vitest';
import { renderDiffView } from '../src/ui/diff-view.js';
import type { ShapeDiff } from '../src/types.js';

describe('renderDiffView', () => {
  it('shows "No changes" for empty diffs', () => {
    const result = renderDiffView([]);
    expect(result).toContain('No changes detected');
  });

  it('renders added fields with +', () => {
    const diffs: ShapeDiff[] = [
      {
        path: 'phone',
        type: 'added',
        breaking: false,
        new_type: '<string>',
        detail: 'Field "phone" was added',
      },
    ];

    const result = renderDiffView(diffs);
    expect(result).toContain('+');
    expect(result).toContain('phone');
    expect(result).toContain('<string>');
  });

  it('renders removed fields with -', () => {
    const diffs: ShapeDiff[] = [
      {
        path: 'legacy',
        type: 'removed',
        breaking: true,
        old_type: '<boolean>',
        detail: 'Field "legacy" was removed',
      },
    ];

    const result = renderDiffView(diffs);
    expect(result).toContain('-');
    expect(result).toContain('legacy');
    expect(result).toContain('<boolean>');
  });

  it('renders type changes with ~', () => {
    const diffs: ShapeDiff[] = [
      {
        path: 'age',
        type: 'type_changed',
        breaking: true,
        old_type: '<string>',
        new_type: '<integer>',
        detail: 'Type changed',
      },
    ];

    const result = renderDiffView(diffs);
    expect(result).toContain('~');
    expect(result).toContain('age');
  });

  it('groups diffs by parent path', () => {
    const diffs: ShapeDiff[] = [
      {
        path: 'user.name',
        type: 'type_changed',
        breaking: true,
        old_type: '<string>',
        new_type: '<integer>',
        detail: 'Type changed',
      },
      {
        path: 'user.email',
        type: 'removed',
        breaking: true,
        old_type: '<string:email>',
        detail: 'Field removed',
      },
    ];

    const result = renderDiffView(diffs);
    expect(result).toContain('user');
    expect(result).toContain('name');
    expect(result).toContain('email');
  });

  it('handles multiple diff types at once', () => {
    const diffs: ShapeDiff[] = [
      { path: 'a', type: 'added', breaking: false, new_type: '<string>', detail: 'added' },
      { path: 'b', type: 'removed', breaking: true, old_type: '<string>', detail: 'removed' },
      { path: 'c', type: 'type_changed', breaking: true, old_type: '<string>', new_type: '<integer>', detail: 'changed' },
    ];

    const result = renderDiffView(diffs);
    expect(result).toContain('+');
    expect(result).toContain('-');
    expect(result).toContain('~');
  });
});
