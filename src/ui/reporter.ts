import pc from 'picocolors';
import Table from 'cli-table3';
import type { TestResult, RequestResult } from '../types.js';

export function printSnapSummary(results: RequestResult[], paths: string[]): void {
  const table = new Table({
    head: [
      pc.bold('Endpoint'),
      pc.bold('Status'),
      pc.bold('Time'),
      pc.bold('Snapshot'),
    ],
    style: { head: [] },
  });

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const endpoint = `${r.endpoint.method} ${r.endpoint.path}`;
    const status = r.error
      ? pc.red(`ERR`)
      : r.status >= 400
        ? pc.yellow(String(r.status))
        : pc.green(String(r.status));
    const time = `${r.response_time_ms}ms`;
    const path = r.error ? pc.red(r.error) : paths[i];

    table.push([endpoint, status, time, path]);
  }

  console.log(table.toString());
  console.log();

  const errors = results.filter((r) => r.error);
  const ok = results.length - errors.length;
  console.log(
    `${pc.green(`✓ ${ok} captured`)}` +
      (errors.length > 0 ? `  ${pc.red(`✗ ${errors.length} failed`)}` : '')
  );
}

export function printTestResults(results: TestResult[], ci: boolean): void {
  if (ci) {
    const output = results.map((r) => ({
      endpoint: r.endpoint,
      status: r.status,
      passed: r.status === 'pass',
      diffs: r.diffs,
      response_time_ms: r.response_time_ms,
    }));
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  for (const r of results) {
    const icon =
      r.status === 'pass'
        ? pc.green('✓')
        : r.status === 'warn'
          ? pc.yellow('⚠')
          : pc.red('✗');

    const line = `${icon} ${r.endpoint}`;
    console.log(line);

    if (r.error) {
      console.log(`  ${pc.red(r.error)}`);
    }

    if (!r.status_match) {
      console.log(`  ${pc.red('Status code mismatch')}`);
    }

    if (r.perf_ok === false) {
      console.log(`  ${pc.yellow(`Slow response: ${r.response_time_ms}ms`)}`);
    }

    for (const d of r.diffs) {
      const color = d.breaking ? pc.red : pc.yellow;
      const prefix = d.type === 'added' ? '+' : d.type === 'removed' ? '-' : '~';
      console.log(`  ${color(`${prefix} ${d.path}: ${d.detail}`)}`);
    }
  }

  console.log();

  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const warned = results.filter((r) => r.status === 'warn').length;

  const parts: string[] = [];
  if (passed > 0) parts.push(pc.green(`✓ ${passed} passed`));
  if (failed > 0) parts.push(pc.red(`✗ ${failed} failed`));
  if (warned > 0) parts.push(pc.yellow(`⚠ ${warned} warning`));
  console.log(parts.join('  '));
}
