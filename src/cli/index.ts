#!/usr/bin/env node

import { Command } from 'commander';
import { resolve } from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { analyzePackage, findDuplicates } from '../analyzer/dependency-analyzer.js';
import { printAnalysisResult, printDuplicatesList, printJsonResult } from './output.js';

const program = new Command();

program
  .name('dep-why')
  .description('Understand why you have multiple versions of a package')
  .version('0.0.1');

// Main command: analyze a specific package
program
  .argument('[package]', 'Package name to analyze')
  .option('-p, --path <dir>', 'Project directory', process.cwd())
  .option('--json', 'Output results as JSON', false)
  .option('--all', 'Show all packages with duplicates', false)
  .action(async (packageName: string | undefined, options: { path: string; json: boolean; all: boolean }) => {
    try {
      const projectPath = resolve(options.path);

      // If --all flag or no package specified, show all duplicates
      if (options.all || !packageName) {
        const spinner = ora('Scanning dependency tree...').start();

        try {
          const duplicates = findDuplicates(projectPath);
          spinner.stop();

          if (options.json) {
            console.log(JSON.stringify({ duplicates }, null, 2));
          } else {
            printDuplicatesList(duplicates);
          }
        } catch (error) {
          spinner.fail('Failed to scan dependencies');
          throw error;
        }

        return;
      }

      // Analyze specific package
      const spinner = ora(`Analyzing ${packageName}...`).start();

      try {
        const result = analyzePackage(packageName, projectPath);
        spinner.stop();

        if (options.json) {
          printJsonResult(result);
        } else {
          printAnalysisResult(result);
        }
      } catch (error) {
        spinner.fail('Analysis failed');
        throw error;
      }

    } catch (error) {
      if (error instanceof Error) {
        console.error(chalk.red(`\n❌ Error: ${error.message}`));
      } else {
        console.error(chalk.red('\n❌ An unexpected error occurred'));
      }
      process.exit(1);
    }
  });

program.parse();
