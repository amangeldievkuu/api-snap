import { Command } from 'commander';
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import pc from 'picocolors';

function prompt(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function generateConfig(baseUrl: string): string {
  return `base_url: ${baseUrl}

defaults:
  headers:
    Accept: application/json
  timeout: 5000
  max_response_time: 300

endpoints:
  - method: GET
    path: /api/health
    description: Health check

scrub:
  auto: true
  paths: []
`;
}

export const initCommand = new Command('init')
  .description('Generate a starter api-snap.yml config')
  .option('--url <url>', 'Base URL for the API')
  .action(async (opts) => {
    try {
      const configPath = resolve(process.cwd(), 'api-snap.yml');

      if (existsSync(configPath)) {
        const answer = await prompt(
          pc.yellow('api-snap.yml already exists. Overwrite? (y/N) ')
        );
        if (answer.toLowerCase() !== 'y') {
          console.log('Aborted.');
          return;
        }
      }

      let baseUrl = opts.url;
      if (!baseUrl) {
        baseUrl = await prompt('Base URL (e.g. http://localhost:3000): ');
      }
      if (!baseUrl) {
        baseUrl = 'http://localhost:3000';
      }

      const config = generateConfig(baseUrl);
      writeFileSync(configPath, config, 'utf-8');

      const snapshotDir = resolve(process.cwd(), '.snapshots');
      if (!existsSync(snapshotDir)) {
        mkdirSync(snapshotDir, { recursive: true });
      }

      console.log(pc.green('\n✓ Created api-snap.yml'));
      console.log(pc.green('✓ Created .snapshots/ directory'));
      console.log('\nNext steps:');
      console.log('  1. Edit api-snap.yml to add your API endpoints');
      console.log('  2. Run ' + pc.bold('api-snap snap') + ' to capture baseline snapshots');
      console.log('  3. Run ' + pc.bold('api-snap test') + ' to test for changes');
    } catch (err) {
      console.error(pc.red(err instanceof Error ? err.message : String(err)));
      process.exit(1);
    }
  });
