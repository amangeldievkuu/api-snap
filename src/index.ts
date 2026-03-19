import { Command } from 'commander';
import { snapCommand } from './commands/snap.js';
import { testCommand } from './commands/test.js';
import { initCommand } from './commands/init.js';
import { diffCommand } from './commands/diff.js';

const program = new Command();

program
  .name('api-snap')
  .description('Snapshot testing for APIs — catch breaking changes without writing tests')
  .version('0.1.0');

program.addCommand(snapCommand);
program.addCommand(testCommand);
program.addCommand(initCommand);
program.addCommand(diffCommand);

program.parse();
