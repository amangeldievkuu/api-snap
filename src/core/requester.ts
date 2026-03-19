import type { EndpointConfig, ResolvedConfig, RequestResult } from '../types.js';
import { DEFAULT_CONCURRENCY } from './constants.js';

async function executeOne(
  endpoint: EndpointConfig,
  config: ResolvedConfig
): Promise<RequestResult> {
  const url = new URL(endpoint.path, config.base_url);

  if (endpoint.params) {
    for (const [key, value] of Object.entries(endpoint.params)) {
      url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = {
    ...config.headers,
    ...endpoint.headers,
  };

  const init: RequestInit = {
    method: endpoint.method,
    headers,
    signal: AbortSignal.timeout(config.timeout),
  };

  if (['POST', 'PUT', 'PATCH'].includes(endpoint.method) && endpoint.body !== undefined) {
    try {
      init.body = JSON.stringify(endpoint.body);
    } catch (err) {
      return {
        endpoint,
        status: 0,
        headers: {},
        body: null,
        response_time_ms: 0,
        error: `Failed to serialize request body: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
  }

  const start = performance.now();

  try {
    const response = await fetch(url.toString(), init);
    const elapsed = performance.now() - start;

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    let body: unknown;
    const text = await response.text();
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json') || text.startsWith('{') || text.startsWith('[')) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    } else {
      body = text;
    }

    return {
      endpoint,
      status: response.status,
      headers: responseHeaders,
      body,
      response_time_ms: Math.round(elapsed),
    };
  } catch (err) {
    const elapsed = performance.now() - start;
    return {
      endpoint,
      status: 0,
      headers: {},
      body: null,
      response_time_ms: Math.round(elapsed),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function executeRequests(
  endpoints: EndpointConfig[],
  config: ResolvedConfig,
  options: { concurrency?: number } = {}
): Promise<RequestResult[]> {
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const results: RequestResult[] = new Array(endpoints.length);
  let index = 0;

  async function worker(): Promise<void> {
    while (index < endpoints.length) {
      const current = index++;
      results[current] = await executeOne(endpoints[current], config);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, endpoints.length) },
    () => worker()
  );

  await Promise.all(workers);
  return results;
}
