import type { z } from 'zod';
import type { ConfigSchema, EndpointSchema, ScrubSchema } from './core/config.js';

export type Shape =
  | '<string>'
  | '<string:uuid>'
  | '<string:email>'
  | '<string:url>'
  | '<string:iso-date>'
  | '<number>'
  | '<integer>'
  | '<boolean>'
  | '<null>'
  | '<unknown>'
  | '[]'
  | Shape[]
  | { [key: string]: Shape };

export type Config = z.infer<typeof ConfigSchema>;
export type EndpointConfig = z.infer<typeof EndpointSchema>;
export type ScrubConfig = z.infer<typeof ScrubSchema>;

export interface ResolvedConfig {
  base_url: string;
  headers: Record<string, string>;
  timeout: number;
  max_response_time: number;
  endpoints: EndpointConfig[];
  scrub?: ScrubConfig;
}

export interface RequestResult {
  endpoint: EndpointConfig;
  status: number;
  headers: Record<string, string>;
  body: unknown;
  response_time_ms: number;
  error?: string;
}

export interface Snapshot {
  _meta: {
    endpoint: string;
    status: number;
    captured_at: string;
    response_time_ms: number;
    content_type: string;
  };
  shape: Shape;
  headers: Record<string, string>;
}

export interface ShapeDiff {
  path: string;
  type: 'added' | 'removed' | 'type_changed';
  breaking: boolean;
  old_type?: string;
  new_type?: string;
  detail: string;
}

export interface TestResult {
  endpoint: string;
  status: 'pass' | 'fail' | 'warn';
  diffs: ShapeDiff[];
  status_match: boolean;
  response_time_ms: number;
  perf_ok?: boolean;
  error?: string;
}
