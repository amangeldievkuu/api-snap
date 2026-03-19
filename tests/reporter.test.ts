import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { printTestResults, printSnapSummary } from '../src/ui/reporter.js';
import type { TestResult, RequestResult, EndpointConfig } from '../src/types.js';

describe('printTestResults', () => {
  let output: string[];
  const originalLog = console.log;

  beforeEach(() => {
    output = [];
    console.log = (...args: unknown[]) => {
      output.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.log = originalLog;
  });

  it('prints pass for clean results', () => {
    const results: TestResult[] = [
      {
        endpoint: 'GET /api/users',
        status: 'pass',
        diffs: [],
        status_match: true,
        response_time_ms: 50,
      },
    ];

    printTestResults(results, false);
    const text = output.join('\n');
    expect(text).toContain('GET /api/users');
    expect(text).toContain('1 passed');
  });

  it('prints failures with diff details', () => {
    const results: TestResult[] = [
      {
        endpoint: 'GET /api/users',
        status: 'fail',
        diffs: [
          {
            path: 'name',
            type: 'removed',
            breaking: true,
            old_type: '<string>',
            detail: 'Field "name" was removed (was <string>)',
          },
        ],
        status_match: true,
        response_time_ms: 50,
      },
    ];

    printTestResults(results, false);
    const text = output.join('\n');
    expect(text).toContain('1 failed');
    expect(text).toContain('name');
    expect(text).toContain('removed');
  });

  it('prints status mismatch', () => {
    const results: TestResult[] = [
      {
        endpoint: 'GET /api/users',
        status: 'fail',
        diffs: [],
        status_match: false,
        response_time_ms: 50,
      },
    ];

    printTestResults(results, false);
    const text = output.join('\n');
    expect(text).toContain('Status code mismatch');
  });

  it('prints slow response warning', () => {
    const results: TestResult[] = [
      {
        endpoint: 'GET /api/users',
        status: 'fail',
        diffs: [],
        status_match: true,
        response_time_ms: 5000,
        perf_ok: false,
      },
    ];

    printTestResults(results, false);
    const text = output.join('\n');
    expect(text).toContain('Slow response');
    expect(text).toContain('5000ms');
  });

  it('prints error messages', () => {
    const results: TestResult[] = [
      {
        endpoint: 'GET /api/users',
        status: 'fail',
        diffs: [],
        status_match: false,
        response_time_ms: 0,
        error: 'Connection refused',
      },
    ];

    printTestResults(results, false);
    const text = output.join('\n');
    expect(text).toContain('Connection refused');
  });

  it('outputs valid JSON in CI mode', () => {
    const results: TestResult[] = [
      {
        endpoint: 'GET /api/users',
        status: 'pass',
        diffs: [],
        status_match: true,
        response_time_ms: 50,
      },
      {
        endpoint: 'POST /api/items',
        status: 'fail',
        diffs: [
          {
            path: 'id',
            type: 'type_changed',
            breaking: true,
            old_type: '<string>',
            new_type: '<integer>',
            detail: 'Type changed',
          },
        ],
        status_match: true,
        response_time_ms: 100,
      },
    ];

    printTestResults(results, true);
    const jsonStr = output.join('\n');
    const parsed = JSON.parse(jsonStr);

    expect(parsed).toHaveLength(2);
    expect(parsed[0].passed).toBe(true);
    expect(parsed[1].passed).toBe(false);
    expect(parsed[1].diffs).toHaveLength(1);
  });

  it('prints mixed results summary', () => {
    const results: TestResult[] = [
      { endpoint: 'GET /a', status: 'pass', diffs: [], status_match: true, response_time_ms: 10 },
      { endpoint: 'GET /b', status: 'fail', diffs: [], status_match: false, response_time_ms: 10 },
      { endpoint: 'GET /c', status: 'warn', diffs: [], status_match: true, response_time_ms: 10, error: 'No snapshot' },
    ];

    printTestResults(results, false);
    const text = output.join('\n');
    expect(text).toContain('1 passed');
    expect(text).toContain('1 failed');
    expect(text).toContain('1 warning');
  });
});

describe('printSnapSummary', () => {
  let output: string[];
  const originalLog = console.log;

  beforeEach(() => {
    output = [];
    console.log = (...args: unknown[]) => {
      output.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.log = originalLog;
  });

  it('prints captured count', () => {
    const endpoint: EndpointConfig = { method: 'GET', path: '/api/users' };
    const results: RequestResult[] = [
      { endpoint, status: 200, headers: {}, body: {}, response_time_ms: 50 },
    ];

    printSnapSummary(results, ['/path/to/snap.json']);
    const text = output.join('\n');
    expect(text).toContain('1 captured');
  });

  it('prints errors', () => {
    const endpoint: EndpointConfig = { method: 'GET', path: '/api/down' };
    const results: RequestResult[] = [
      { endpoint, status: 0, headers: {}, body: null, response_time_ms: 0, error: 'fetch failed' },
    ];

    printSnapSummary(results, ['']);
    const text = output.join('\n');
    expect(text).toContain('1 failed');
  });
});
