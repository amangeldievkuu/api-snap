import { describe, it, expect } from 'vitest';
import { scrub } from '../src/core/scrubber.js';

describe('scrub', () => {
  describe('auto mode', () => {
    it('replaces UUIDs', () => {
      const data = { id: '550e8400-e29b-41d4-a716-446655440000', name: 'Alice' };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({ id: '__UUID__', name: 'Alice' });
    });

    it('replaces ISO timestamps', () => {
      const data = { created_at: '2024-01-15T10:30:00Z', name: 'test' };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({ created_at: '__TIMESTAMP__', name: 'test' });
    });

    it('replaces JWTs', () => {
      const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456';
      const data = { token: jwt };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({ token: '__JWT__' });
    });

    it('replaces MongoDB ObjectIDs', () => {
      const data = { _id: '507f1f77bcf86cd799439011' };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({ _id: '__OBJECTID__' });
    });

    it('leaves non-dynamic strings untouched', () => {
      const data = { name: 'Alice', role: 'admin', count: 42 };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({ name: 'Alice', role: 'admin', count: 42 });
    });

    it('scrubs nested objects', () => {
      const data = {
        user: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          profile: {
            created_at: '2024-01-15T10:30:00Z',
          },
        },
      };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({
        user: {
          id: '__UUID__',
          profile: {
            created_at: '__TIMESTAMP__',
          },
        },
      });
    });

    it('scrubs arrays', () => {
      const data = [
        { id: '550e8400-e29b-41d4-a716-446655440000' },
        { id: '660e8400-e29b-41d4-a716-446655440001' },
      ];
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual([{ id: '__UUID__' }, { id: '__UUID__' }]);
    });
  });

  describe('path mode', () => {
    it('scrubs $.*.id (wildcard children)', () => {
      const data = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ];
      const result = scrub(data, { auto: false, paths: ['$.*.id'] });
      expect(result).toEqual([
        { id: '__SCRUBBED__', name: 'Alice' },
        { id: '__SCRUBBED__', name: 'Bob' },
      ]);
    });

    it('scrubs $..token (recursive descent)', () => {
      const data = {
        auth: { token: 'secret123' },
        nested: {
          deep: { token: 'secret456' },
        },
      };
      const result = scrub(data, { auto: false, paths: ['$..token'] });
      expect(result).toEqual({
        auth: { token: '__SCRUBBED__' },
        nested: {
          deep: { token: '__SCRUBBED__' },
        },
      });
    });

    it('scrubs $.users[*].email (array wildcard)', () => {
      const data = {
        users: [
          { email: 'a@b.com', name: 'Alice' },
          { email: 'c@d.com', name: 'Bob' },
        ],
      };
      const result = scrub(data, { auto: false, paths: ['$.users[*].email'] });
      expect(result).toEqual({
        users: [
          { email: '__SCRUBBED__', name: 'Alice' },
          { email: '__SCRUBBED__', name: 'Bob' },
        ],
      });
    });
  });

  describe('combined modes', () => {
    it('auto + path scrubbing together', () => {
      const data = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        secret: 'my-secret-value',
      };
      const result = scrub(data, { auto: true, paths: ['$..secret'] });
      expect(result).toEqual({ id: '__UUID__', secret: '__SCRUBBED__' });
    });
  });

  describe('edge cases', () => {
    it('handles null input', () => {
      expect(scrub(null, { auto: true, paths: [] })).toBeNull();
    });

    it('handles undefined input', () => {
      expect(scrub(undefined, { auto: false, paths: [] })).toBeUndefined();
    });

    it('handles primitive number input', () => {
      expect(scrub(42, { auto: true, paths: [] })).toBe(42);
    });

    it('handles primitive boolean input', () => {
      expect(scrub(true, { auto: true, paths: [] })).toBe(true);
    });

    it('handles empty object', () => {
      expect(scrub({}, { auto: true, paths: [] })).toEqual({});
    });

    it('handles empty array', () => {
      expect(scrub([], { auto: true, paths: [] })).toEqual([]);
    });

    it('handles deeply nested structures', () => {
      const data = {
        a: { b: { c: { d: { id: '550e8400-e29b-41d4-a716-446655440000' } } } },
      };
      const result = scrub(data, { auto: true, paths: [] }) as Record<string, any>;
      expect(result.a.b.c.d.id).toBe('__UUID__');
    });

    it('scrubs multiple paths in sequence', () => {
      const data = { token: 'secret', password: 'hunter2', name: 'Alice' };
      const result = scrub(data, {
        auto: false,
        paths: ['$..token', '$..password'],
      });
      expect(result).toEqual({ token: '__SCRUBBED__', password: '__SCRUBBED__', name: 'Alice' });
    });

    it('path scrub on non-matching data is a no-op', () => {
      const data = { name: 'Alice' };
      const result = scrub(data, { auto: false, paths: ['$..nonexistent'] });
      expect(result).toEqual({ name: 'Alice' });
    });

    it('auto scrub does not touch short hex strings', () => {
      // 24-char hex is ObjectID, but shorter ones should be left alone
      const data = { code: 'abc123' };
      const result = scrub(data, { auto: true, paths: [] });
      expect(result).toEqual({ code: 'abc123' });
    });

    it('handles arrays of arrays', () => {
      const data = [[{ id: '550e8400-e29b-41d4-a716-446655440000' }]];
      const result = scrub(data, { auto: true, paths: [] }) as any[][];
      expect(result[0][0].id).toBe('__UUID__');
    });
  });
});
