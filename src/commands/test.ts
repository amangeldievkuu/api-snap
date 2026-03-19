import { Command } from 'commander';
import { watch, type FSWatcher } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from '../core/config.js';
import { executeRequests } from '../core/requester.js';
import { scrub } from '../core/scrubber.js';
import { extractShape } from '../core/shaper.js';
import { loadSnapshot } from '../core/snapshot-io.js';
import { diffShapes } from '../core/differ.js';
import { printTestResults } from '../ui/reporter.js';
import type { TestResult } from '../types.js';
import pc from 'picocolors';

async function runTests(opts: {
  env?: string;
  ci?: boolean;
  strict?: boolean;
  perf?: boolean;
  failOn?: string;
  config?: string;
}): Promise<boolean> {
  const config = loadConfig(opts.config, opts.env);
  const results = await executeRequests(config.endpoints, config);
  const failOn = opts.failOn ?? 'breaking';
  const testResults: TestResult[] = [];

  for (const result of results) {
    const endpointName = `${result.endpoint.method} ${result.endpoint.path}`;

    if (result.error) {
      testResults.push({
        endpoint: endpointName,
        status: 'fail',
        diffs: [],
        status_match: false,
        response_time_ms: result.response_time_ms,
        error: result.error,
      });
      continue;
    }

    const baseline = loadSnapshot(result.endpoint);

    if (!baseline) {
      testResults.push({
        endpoint: endpointName,
        status: 'warn',
        diffs: [],
        status_match: true,
        response_time_ms: result.response_time_ms,
        error: 'No baseline snapshot found. Run "api-snap snap" first.',
      });
      continue;
    }

    let body = result.body;
    if (config.scrub) {
      body = scrub(body, config.scrub);
    }

    const currentShape = extractShape(body);
    const diffs = diffShapes(baseline.shape, currentShape);

    const expectedStatus = result.endpoint.expect_status ?? baseline._meta.status;
    const statusMatch = result.status === expectedStatus;

    let perfOk: boolean | undefined;
    if (opts.perf) {
      perfOk = result.response_time_ms <= config.max_response_time;
    }

    const hasBreaking = diffs.some((d) => d.breaking);
    const hasAnyChange = diffs.length > 0;
    const failed =
      !statusMatch ||
      (perfOk === false) ||
      (failOn === 'all' && hasAnyChange) ||
      (failOn === 'breaking' && hasBreaking) ||
      (opts.strict && hasAnyChange);

    testResults.push({
      endpoint: endpointName,
      status: failed ? 'fail' : 'pass',
      diffs,
      status_match: statusMatch,
      response_time_ms: result.response_time_ms,
      perf_ok: perfOk,
    });
  }

  printTestResults(testResults, opts.ci ?? false);

  return testResults.every((r) => r.status !== 'fail');
}

export const testCommand = new Command('test')
  .description('Test current API responses against saved snapshots')
  .option('--env <name>', 'Use a named environment')
  .option('--ci', 'JSON output, no colors')
  .option('--strict', 'Treat all changes as failures')
  .option('--perf', 'Include response time checks')
  .option('--fail-on <level>', 'What counts as failure: breaking|all', 'breaking')
  .option('--watch', 'Re-run on config changes')
  .option('--config <path>', 'Custom config file path')
  .action(async (opts) => {
    try {
      const allPassed = await runTests(opts);

      if (opts.watch) {
        const configPath = resolve(process.cwd(), opts.config ?? 'api-snap.yml');
        console.log(pc.dim(`\nWatching ${configPath} for changes...\n`));

        let watcher: FSWatcher | undefined;

        const cleanup = () => {
          if (watcher) {
            watcher.close();
            watcher = undefined;
          }
          process.exit(0);
        };

        process.on('SIGINT', cleanup);
        process.on('SIGTERM', cleanup);

        watcher = watch(configPath, async () => {
          try {
            console.log(pc.dim('Config changed, re-running tests...\n'));
            await runTests(opts);
          } catch (err) {
            console.error(pc.red(err instanceof Error ? err.message : String(err)));
          }
        });
      } else if (!allPassed) {
        process.exit(1);
      }
    } catch (err) {
      console.error(pc.red(err instanceof Error ? err.message : String(err)));
      process.exit(1);
    }
  });
