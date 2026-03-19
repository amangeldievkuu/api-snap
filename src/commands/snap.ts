import { Command } from 'commander';
import { loadConfig } from '../core/config.js';
import { executeRequests } from '../core/requester.js';
import { scrub } from '../core/scrubber.js';
import { extractShape } from '../core/shaper.js';
import { saveSnapshot, loadSnapshot } from '../core/snapshot-io.js';
import { printSnapSummary } from '../ui/reporter.js';
import type { Snapshot } from '../types.js';
import pc from 'picocolors';

export const snapCommand = new Command('snap')
  .description('Capture snapshots from live API endpoints')
  .option('--env <name>', 'Use a named environment')
  .option('-u, --update', 'Overwrite existing snapshots')
  .option('--config <path>', 'Custom config file path')
  .action(async (opts) => {
    try {
      const config = loadConfig(opts.config, opts.env);
      const results = await executeRequests(config.endpoints, config);

      const paths: string[] = [];

      for (const result of results) {
        if (result.error) {
          paths.push('');
          continue;
        }

        // Check if snapshot exists and --update not set
        if (!opts.update) {
          const existing = loadSnapshot(result.endpoint);
          if (existing) {
            paths.push(pc.yellow('(exists, use -u to update)'));
            continue;
          }
        }

        let body = result.body;
        if (config.scrub) {
          body = scrub(body, config.scrub);
        }

        const shape = extractShape(body);
        const snapshot: Snapshot = {
          _meta: {
            endpoint: `${result.endpoint.method} ${result.endpoint.path}`,
            status: result.status,
            captured_at: new Date().toISOString(),
            response_time_ms: result.response_time_ms,
            content_type: result.headers['content-type'] ?? 'unknown',
          },
          shape,
          headers: result.headers,
        };

        const filePath = saveSnapshot(result.endpoint, snapshot);
        paths.push(filePath);
      }

      printSnapSummary(results, paths);
    } catch (err) {
      console.error(pc.red(err instanceof Error ? err.message : String(err)));
      process.exit(1);
    }
  });
