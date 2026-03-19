import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { executeRequests } from '../src/core/requester.js';
import type { EndpointConfig, ResolvedConfig } from '../src/types.js';

function makeConfig(overrides: Partial<ResolvedConfig> = {}): ResolvedConfig {
  return {
    base_url: 'http://localhost:9999',
    headers: {},
    timeout: 5000,
    max_response_time: 300,
    endpoints: [],
    ...overrides,
  };
}

function makeEndpoint(overrides: Partial<EndpointConfig> = {}): EndpointConfig {
  return {
    method: 'GET',
    path: '/test',
    ...overrides,
  };
}

describe('executeRequests', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('returns results for successful JSON response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1, name: 'test' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const config = makeConfig();
    const endpoints = [makeEndpoint()];
    const results = await executeRequests(endpoints, config);

    expect(results).toHaveLength(1);
    expect(results[0].status).toBe(200);
    expect(results[0].body).toEqual({ id: 1, name: 'test' });
    expect(results[0].error).toBeUndefined();
    expect(results[0].response_time_ms).toBeGreaterThanOrEqual(0);
  });

  it('handles plain text response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('Hello, world!', {
        status: 200,
        headers: { 'content-type': 'text/plain' },
      })
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].status).toBe(200);
    expect(results[0].body).toBe('Hello, world!');
  });

  it('parses JSON from text/plain content-type', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('{"sneaky": true}', {
        status: 200,
        headers: { 'content-type': 'text/plain' },
      })
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].body).toEqual({ sneaky: true });
  });

  it('handles malformed JSON with application/json content-type', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('not valid json {{{', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].status).toBe(200);
    expect(results[0].error).toBeUndefined();
    // Falls back to text when JSON parsing fails
    expect(results[0].body).toBe('not valid json {{{');
  });

  it('handles network error (fetch failure)', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('fetch failed'));

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].status).toBe(0);
    expect(results[0].error).toBe('fetch failed');
    expect(results[0].body).toBeNull();
  });

  it('handles DNS resolution failure', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(
      new TypeError('getaddrinfo ENOTFOUND localhost')
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].status).toBe(0);
    expect(results[0].error).toContain('ENOTFOUND');
  });

  it('handles connection refused', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(
      new Error('connect ECONNREFUSED 127.0.0.1:9999')
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].status).toBe(0);
    expect(results[0].error).toContain('ECONNREFUSED');
  });

  it('handles 4xx/5xx responses without error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      })
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].status).toBe(404);
    expect(results[0].error).toBeUndefined();
    expect(results[0].body).toEqual({ error: 'Not Found' });
  });

  it('sends POST body as JSON', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('{"ok": true}', {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    );

    const endpoint = makeEndpoint({
      method: 'POST',
      path: '/api/items',
      body: { name: 'test', value: 42 },
    });

    await executeRequests([endpoint], makeConfig());

    const call = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const init = call[1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"name":"test","value":42}');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('handles circular reference in request body gracefully', async () => {
    const circular: Record<string, unknown> = { name: 'test' };
    circular.self = circular;

    const endpoint = makeEndpoint({
      method: 'POST',
      path: '/api/items',
      body: circular,
    });

    const results = await executeRequests([endpoint], makeConfig());

    expect(results[0].status).toBe(0);
    expect(results[0].error).toContain('serialize request body');
  });

  it('merges endpoint headers with config headers', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const config = makeConfig({ headers: { Authorization: 'Bearer abc' } });
    const endpoint = makeEndpoint({ headers: { 'X-Custom': 'value' } });

    await executeRequests([endpoint], config);

    const call = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const headers = (call[1] as RequestInit).headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer abc');
    expect(headers['X-Custom']).toBe('value');
  });

  it('appends query params', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const endpoint = makeEndpoint({
      path: '/api/search',
      params: { q: 'hello', page: '1' },
    });

    await executeRequests([endpoint], makeConfig());

    const call = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const url = call[0] as string;
    expect(url).toContain('q=hello');
    expect(url).toContain('page=1');
  });

  it('handles multiple endpoints concurrently', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      callCount++;
      return new Response(JSON.stringify({ n: callCount }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const endpoints = Array.from({ length: 10 }, (_, i) =>
      makeEndpoint({ path: `/api/item/${i}` })
    );

    const results = await executeRequests(endpoints, makeConfig());

    expect(results).toHaveLength(10);
    expect(results.every((r) => r.status === 200)).toBe(true);
  });

  it('respects concurrency limit', async () => {
    let activeCalls = 0;
    let maxActive = 0;

    globalThis.fetch = vi.fn().mockImplementation(async () => {
      activeCalls++;
      maxActive = Math.max(maxActive, activeCalls);
      await new Promise((r) => setTimeout(r, 10));
      activeCalls--;
      return new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const endpoints = Array.from({ length: 10 }, (_, i) =>
      makeEndpoint({ path: `/api/${i}` })
    );

    await executeRequests(endpoints, makeConfig(), { concurrency: 2 });

    expect(maxActive).toBeLessThanOrEqual(2);
  });

  it('returns empty array for empty endpoints', async () => {
    const results = await executeRequests([], makeConfig());
    expect(results).toEqual([]);
  });

  it('captures response headers', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('{}', {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-request-id': 'abc-123',
        },
      })
    );

    const results = await executeRequests([makeEndpoint()], makeConfig());

    expect(results[0].headers['content-type']).toBe('application/json');
    expect(results[0].headers['x-request-id']).toBe('abc-123');
  });
});
