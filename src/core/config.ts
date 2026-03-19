import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { interpolateEnv } from './env.js';
import { DEFAULT_TIMEOUT, DEFAULT_MAX_RESPONSE_TIME } from './constants.js';
import type { ResolvedConfig } from '../types.js';

export const ScrubSchema = z.object({
  auto: z.boolean().optional().default(false),
  paths: z.array(z.string()).optional().default([]),
});

export const EndpointSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string().startsWith('/'),
  description: z.string().optional(),
  headers: z.record(z.string(), z.string()).optional(),
  body: z.any().optional(),
  params: z.record(z.string(), z.string()).optional(),
  expect_status: z.number().optional(),
});

const EnvironmentSchema = z.object({
  base_url: z.string().url().optional(),
  headers: z.record(z.string(), z.string()).optional(),
});

const DefaultsSchema = z.object({
  headers: z.record(z.string(), z.string()).optional(),
  timeout: z.number().default(DEFAULT_TIMEOUT),
  max_response_time: z.number().default(DEFAULT_MAX_RESPONSE_TIME),
});

export const ConfigSchema = z.object({
  base_url: z.string().url(),
  defaults: DefaultsSchema.default({ timeout: DEFAULT_TIMEOUT, max_response_time: DEFAULT_MAX_RESPONSE_TIME }),
  environments: z.record(z.string(), EnvironmentSchema).optional(),
  endpoints: z.array(EndpointSchema).min(1),
  scrub: ScrubSchema.optional(),
});

export function loadConfig(configPath?: string, env?: string): ResolvedConfig {
  const filePath = resolve(process.cwd(), configPath ?? 'api-snap.yml');

  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf-8');
  } catch {
    throw new Error(`Config file not found: ${filePath}`);
  }

  const parsed = parseYaml(raw);
  const interpolated = interpolateEnv(parsed);
  const config = ConfigSchema.parse(interpolated);

  let base_url = config.base_url;
  let headers: Record<string, string> = config.defaults?.headers ?? {};

  if (env) {
    const envConfig = config.environments?.[env];
    if (!envConfig) {
      throw new Error(
        `Environment "${env}" not found in config. Available: ${Object.keys(config.environments ?? {}).join(', ') || 'none'}`
      );
    }
    if (envConfig.base_url) base_url = envConfig.base_url;
    if (envConfig.headers) headers = { ...headers, ...envConfig.headers };
  }

  return {
    base_url,
    headers,
    timeout: config.defaults?.timeout ?? DEFAULT_TIMEOUT,
    max_response_time: config.defaults?.max_response_time ?? DEFAULT_MAX_RESPONSE_TIME,
    endpoints: config.endpoints,
    scrub: config.scrub,
  };
}
