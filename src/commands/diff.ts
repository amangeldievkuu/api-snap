import { Command } from 'commander';
import { loadConfig } from '../core/config.js';
import { executeRequests } from '../core/requester.js';
import { scrub } from '../core/scrubber.js';
import { extractShape } from '../core/shaper.js';
import { loadSnapshotByName } from '../core/snapshot-io.js';
import { diffShapes } from '../core/differ.js';
import { renderDiffView } from '../ui/diff-view.js';
import pc from 'picocolors';

export const diffCommand = new Command('diff')
  .description('Show detailed diff for a single endpoint')
  .argument('<endpoint>', 'Endpoint identifier, e.g. "GET /api/users"')
  .option('--env <name>', 'Use a named environment')
  .option('--config <path>', 'Custom config file path')
  .action(async (endpointArg: string, opts) => {
    try {
      const baseline = loadSnapshotByName(endpointArg);
      if (!baseline) {
        console.error(
          pc.red(`No snapshot found for "${endpointArg}". Run "api-snap snap" first.`)
        );
        process.exit(1);
      }

      const config = loadConfig(opts.config, opts.env);

      // Find matching endpoint in config
      const [method, path] = endpointArg.split(' ', 2);
      const endpoint = config.endpoints.find(
        (e) => e.method === method && e.path === path
      );

      if (!endpoint) {
        console.error(
          pc.red(`Endpoint "${endpointArg}" not found in config.`)
        );
        process.exit(1);
      }

      const results = await executeRequests([endpoint], config);
      const result = results[0];

      if (result.error) {
        console.error(pc.red(`Request failed: ${result.error}`));
        process.exit(1);
      }

      let body = result.body;
      if (config.scrub) {
        body = scrub(body, config.scrub);
      }

      const currentShape = extractShape(body);
      const diffs = diffShapes(baseline.shape, currentShape);

      console.log(pc.bold(`\nDiff for ${endpointArg}\n`));
      console.log(renderDiffView(diffs));
      console.log();

      if (diffs.some((d) => d.breaking)) {
        console.log(pc.red(`${diffs.filter((d) => d.breaking).length} breaking change(s)`));
      }
      if (diffs.filter((d) => !d.breaking).length > 0) {
        console.log(
          pc.yellow(`${diffs.filter((d) => !d.breaking).length} non-breaking change(s)`)
        );
      }
    } catch (err) {
      console.error(pc.red(err instanceof Error ? err.message : String(err)));
      process.exit(1);
    }
  });
