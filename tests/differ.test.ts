import { describe, it, expect } from 'vitest';
import { diffShapes } from '../src/core/differ.js';
import type { Shape } from '../src/types.js';

describe('diffShapes', () => {
  it('identical shapes → empty diff', () => {
    const shape: Shape = { name: '<string>', age: '<integer>' };
    expect(diffShapes(shape, shape)).toEqual([]);
  });

  it('added field → non-breaking', () => {
    const baseline: Shape = { name: '<string>' };
    const current: Shape = { name: '<string>', phone: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('added');
    expect(diffs[0].breaking).toBe(false);
    expect(diffs[0].path).toBe('phone');
  });

  it('removed field → breaking', () => {
    const baseline: Shape = { name: '<string>', phone: '<string>' };
    const current: Shape = { name: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('removed');
    expect(diffs[0].breaking).toBe(true);
    expect(diffs[0].path).toBe('phone');
  });

  it('type changed → breaking', () => {
    const baseline: Shape = { age: '<string>' };
    const current: Shape = { age: '<integer>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('type_changed');
    expect(diffs[0].breaking).toBe(true);
    expect(diffs[0].old_type).toBe('<string>');
    expect(diffs[0].new_type).toBe('<integer>');
  });

  it('nested field changes', () => {
    const baseline: Shape = {
      user: { name: '<string>', address: { city: '<string>' } },
    };
    const current: Shape = {
      user: { name: '<string>', address: { city: '<integer>' } },
    };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].path).toBe('user.address.city');
    expect(diffs[0].type).toBe('type_changed');
  });

  it('array element shape changes', () => {
    const baseline: Shape = [{ name: '<string>', age: '<integer>' }];
    const current: Shape = [{ name: '<string>', age: '<string>' }];
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].path).toBe('[0].age');
    expect(diffs[0].type).toBe('type_changed');
  });

  it('object became null → breaking', () => {
    const baseline: Shape = { name: '<string>' };
    const current: Shape = '<null>';
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('type_changed');
    expect(diffs[0].breaking).toBe(true);
  });

  it('null became object → breaking', () => {
    const baseline: Shape = '<null>';
    const current: Shape = { name: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('type_changed');
    expect(diffs[0].breaking).toBe(true);
  });

  it('status code change is a type_changed at root', () => {
    const baseline: Shape = '<string>';
    const current: Shape = '<integer>';
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('type_changed');
    expect(diffs[0].breaking).toBe(true);
  });

  it('multiple changes at once', () => {
    const baseline: Shape = { name: '<string>', age: '<integer>', email: '<string:email>' };
    const current: Shape = { name: '<string>', age: '<string>', phone: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(3);
    const types = diffs.map((d) => d.type).sort();
    expect(types).toEqual(['added', 'removed', 'type_changed']);
  });

  // Edge cases
  it('empty object vs empty object → no diff', () => {
    const baseline: Shape = {};
    const current: Shape = {};
    expect(diffShapes(baseline, current)).toEqual([]);
  });

  it('empty array [] vs empty array [] → no diff', () => {
    expect(diffShapes('[]', '[]')).toEqual([]);
  });

  it('empty object vs object with fields → added', () => {
    const baseline: Shape = {};
    const current: Shape = { name: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('added');
  });

  it('object with fields vs empty object → removed', () => {
    const baseline: Shape = { name: '<string>', age: '<integer>' };
    const current: Shape = {};
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(2);
    expect(diffs.every((d) => d.type === 'removed')).toBe(true);
    expect(diffs.every((d) => d.breaking === true)).toBe(true);
  });

  it('deeply nested array shape changes', () => {
    const baseline: Shape = { data: [{ items: [{ name: '<string>' }] }] };
    const current: Shape = { data: [{ items: [{ name: '<integer>' }] }] };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].path).toBe('data[0].items[0].name');
    expect(diffs[0].type).toBe('type_changed');
  });

  it('string sub-type change is breaking', () => {
    const baseline: Shape = { id: '<string:uuid>' };
    const current: Shape = { id: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('type_changed');
    expect(diffs[0].breaking).toBe(true);
    expect(diffs[0].old_type).toBe('<string:uuid>');
    expect(diffs[0].new_type).toBe('<string>');
  });

  it('array vs object → breaking type change', () => {
    const baseline: Shape = ['<string>'];
    const current: Shape = { name: '<string>' };
    const diffs = diffShapes(baseline, current);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('type_changed');
    expect(diffs[0].breaking).toBe(true);
  });

  it('identical leaf types → no diff', () => {
    expect(diffShapes('<string>', '<string>')).toEqual([]);
    expect(diffShapes('<integer>', '<integer>')).toEqual([]);
    expect(diffShapes('<null>', '<null>')).toEqual([]);
    expect(diffShapes('<boolean>', '<boolean>')).toEqual([]);
  });
});
