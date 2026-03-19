import { describe, it, expect } from 'vitest';
import { extractShape } from '../src/core/shaper.js';

describe('extractShape', () => {
  describe('primitives', () => {
    it('null → <null>', () => {
      expect(extractShape(null)).toBe('<null>');
    });

    it('string → <string>', () => {
      expect(extractShape('hello')).toBe('<string>');
    });

    it('integer → <integer>', () => {
      expect(extractShape(42)).toBe('<integer>');
    });

    it('float → <number>', () => {
      expect(extractShape(3.14)).toBe('<number>');
    });

    it('boolean → <boolean>', () => {
      expect(extractShape(true)).toBe('<boolean>');
      expect(extractShape(false)).toBe('<boolean>');
    });

    it('undefined → <unknown>', () => {
      expect(extractShape(undefined)).toBe('<unknown>');
    });
  });

  describe('string sub-types', () => {
    it('UUID', () => {
      expect(extractShape('550e8400-e29b-41d4-a716-446655440000')).toBe('<string:uuid>');
      expect(extractShape('550E8400-E29B-41D4-A716-446655440000')).toBe('<string:uuid>');
    });

    it('ISO date', () => {
      expect(extractShape('2024-01-15T10:30:00Z')).toBe('<string:iso-date>');
      expect(extractShape('2024-01-15T10:30:00.000Z')).toBe('<string:iso-date>');
      expect(extractShape('2024-01-15T10:30:00+05:00')).toBe('<string:iso-date>');
    });

    it('email', () => {
      expect(extractShape('user@example.com')).toBe('<string:email>');
      expect(extractShape('test.name+tag@domain.co')).toBe('<string:email>');
    });

    it('URL', () => {
      expect(extractShape('https://example.com')).toBe('<string:url>');
      expect(extractShape('http://localhost:3000/api')).toBe('<string:url>');
    });

    it('regular string stays <string>', () => {
      expect(extractShape('just a string')).toBe('<string>');
      expect(extractShape('')).toBe('<string>');
    });
  });

  describe('arrays', () => {
    it('empty array → []', () => {
      expect(extractShape([])).toBe('[]');
    });

    it('array of strings → [<string>]', () => {
      expect(extractShape(['a', 'b', 'c'])).toEqual(['<string>']);
    });

    it('array of objects → shape of first element', () => {
      const data = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ];
      expect(extractShape(data)).toEqual([{ id: '<integer>', name: '<string>' }]);
    });
  });

  describe('objects', () => {
    it('simple object', () => {
      expect(extractShape({ name: 'Alice', age: 30 })).toEqual({
        name: '<string>',
        age: '<integer>',
      });
    });

    it('nested object', () => {
      const data = {
        user: {
          name: 'Alice',
          address: {
            city: 'NYC',
            zip: 10001,
          },
        },
      };
      expect(extractShape(data)).toEqual({
        user: {
          name: '<string>',
          address: {
            city: '<string>',
            zip: '<integer>',
          },
        },
      });
    });

    it('object with null values', () => {
      expect(extractShape({ name: 'Alice', avatar: null })).toEqual({
        name: '<string>',
        avatar: '<null>',
      });
    });
  });

  describe('complex structures', () => {
    it('typical API response', () => {
      const data = {
        data: [
          {
            id: '550e8400-e29b-41d4-a716-446655440000',
            email: 'user@example.com',
            name: 'Alice',
            created_at: '2024-01-15T10:30:00Z',
            score: 95.5,
            active: true,
            avatar: null,
          },
        ],
        meta: {
          total: 100,
          page: 1,
        },
      };

      expect(extractShape(data)).toEqual({
        data: [
          {
            id: '<string:uuid>',
            email: '<string:email>',
            name: '<string>',
            created_at: '<string:iso-date>',
            score: '<number>',
            active: '<boolean>',
            avatar: '<null>',
          },
        ],
        meta: {
          total: '<integer>',
          page: '<integer>',
        },
      });
    });
  });
});
