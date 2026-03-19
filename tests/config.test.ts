import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfigSchema } from '../src/core/config.js';
import { interpolateEnv } from '../src/core/env.js';

describe('ConfigSchema', () => {
  it('parses valid config', () => {
    const config = ConfigSchema.parse({
      base_url: 'http://localhost:3000',
      endpoints: [{ method: 'GET', path: '/api/users' }],
    });
    expect(config.base_url).toBe('http://localhost:3000');
    expect(config.endpoints).toHaveLength(1);
  });

  it('applies defaults', () => {
    const config = ConfigSchema.parse({
      base_url: 'http://localhost:3000',
      endpoints: [{ method: 'GET', path: '/api/users' }],
    });
    expect(config.defaults?.timeout).toBe(5000);
    expect(config.defaults?.max_response_time).toBe(300);
  });

  it('rejects missing base_url', () => {
    expect(() =>
      ConfigSchema.parse({
        endpoints: [{ method: 'GET', path: '/api/users' }],
      })
    ).toThrow();
  });

  it('rejects empty endpoints', () => {
    expect(() =>
      ConfigSchema.parse({
        base_url: 'http://localhost:3000',
        endpoints: [],
      })
    ).toThrow();
  });

  it('rejects invalid method', () => {
    expect(() =>
      ConfigSchema.parse({
        base_url: 'http://localhost:3000',
        endpoints: [{ method: 'INVALID', path: '/api/users' }],
      })
    ).toThrow();
  });

  it('rejects path not starting with /', () => {
    expect(() =>
      ConfigSchema.parse({
        base_url: 'http://localhost:3000',
        endpoints: [{ method: 'GET', path: 'api/users' }],
      })
    ).toThrow();
  });

  it('parses environments', () => {
    const config = ConfigSchema.parse({
      base_url: 'http://localhost:3000',
      environments: {
        staging: { base_url: 'https://staging.example.com' },
      },
      endpoints: [{ method: 'GET', path: '/api/users' }],
    });
    expect(config.environments?.staging?.base_url).toBe('https://staging.example.com');
  });

  it('parses scrub config', () => {
    const config = ConfigSchema.parse({
      base_url: 'http://localhost:3000',
      endpoints: [{ method: 'GET', path: '/api/users' }],
      scrub: { auto: true, paths: ['$.*.id'] },
    });
    expect(config.scrub?.auto).toBe(true);
    expect(config.scrub?.paths).toEqual(['$.*.id']);
  });
});

describe('interpolateEnv', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('replaces ${VAR} in strings', () => {
    process.env.MY_TOKEN = 'abc123';
    expect(interpolateEnv('Bearer ${MY_TOKEN}')).toBe('Bearer abc123');
  });

  it('works recursively in objects', () => {
    process.env.API_URL = 'https://api.example.com';
    const result = interpolateEnv({
      base_url: '${API_URL}',
      nested: { url: '${API_URL}/v2' },
    });
    expect(result).toEqual({
      base_url: 'https://api.example.com',
      nested: { url: 'https://api.example.com/v2' },
    });
  });

  it('works in arrays', () => {
    process.env.VAL = 'test';
    const result = interpolateEnv(['${VAL}', 'static']);
    expect(result).toEqual(['test', 'static']);
  });

  it('throws on missing env var', () => {
    expect(() => interpolateEnv('${NONEXISTENT_VAR_12345}')).toThrow(
      'Environment variable "NONEXISTENT_VAR_12345" is not set'
    );
  });

  it('passes through non-strings unchanged', () => {
    expect(interpolateEnv(42)).toBe(42);
    expect(interpolateEnv(true)).toBe(true);
    expect(interpolateEnv(null)).toBe(null);
  });
});
