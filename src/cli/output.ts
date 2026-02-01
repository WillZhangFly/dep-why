import chalk from 'chalk';
import type { AnalysisResult, DependencyPath, Suggestion } from '../types/index.js';

/**
 * Format a dependency chain for display
 */
function formatChain(path: DependencyPath): string {
  if (path.isDirect) {
    return chalk.green('  └─ (direct dependency in package.json)');
  }

  const lines: string[] = [];
  for (let i = 0; i < path.chain.length; i++) {
    const link = path.chain[i];
    const prefix = i === path.chain.length - 1 ? '  └─ ' : '  ├─ ';
    const indent = '  '.repeat(i);
    lines.push(`${indent}${prefix}${chalk.cyan(link.name)}@${chalk.gray(link.version)}`);
  }

  return lines.join('\n');
}

/**
 * Get version color based on position (newest = green, oldest = red)
 */
function getVersionColor(index: number, total: number): (text: string) => string {
  if (total === 1) return chalk.green;
  if (index === 0) return chalk.green;
  if (index === total - 1) return chalk.red;
  return chalk.yellow;
}

/**
 * Print analysis result to console
 */
export function printAnalysisResult(result: AnalysisResult): void {
  console.log();

  if (result.versions.length === 0) {
    console.log(chalk.yellow(`⚠️  Package "${result.packageName}" not found in dependencies.`));
    console.log(chalk.gray('   Make sure you run this command in a directory with node_modules.'));
    console.log();
    return;
  }

  // Header
  if (result.hasDuplicates) {
    console.log(chalk.bold.yellow(`📦 Why you have ${result.versions.length} versions of ${result.packageName}:`));
  } else {
    console.log(chalk.bold.green(`📦 ${result.packageName} - Single version installed:`));
  }
  console.log();

  // Sort versions (newest first for display)
  const sortedVersions = [...result.versions].sort((a, b) => {
    // Direct dependencies first
    if (a.isDirectDep && !b.isDirectDep) return -1;
    if (!a.isDirectDep && b.isDirectDep) return 1;
    return 0;
  });

  // Print each version
  for (let i = 0; i < sortedVersions.length; i++) {
    const versionInfo = sortedVersions[i];
    const versionColor = getVersionColor(i, sortedVersions.length);

    console.log(versionColor(`${result.packageName}@${versionInfo.version}`) +
      chalk.gray(` (${versionInfo.count} instance${versionInfo.count > 1 ? 's' : ''})`));

    // Show up to 3 paths for each version
    const pathsToShow = versionInfo.paths.slice(0, 3);
    for (const path of pathsToShow) {
      console.log(formatChain(path));
    }

    if (versionInfo.paths.length > 3) {
      console.log(chalk.gray(`  ... and ${versionInfo.paths.length - 3} more paths`));
    }

    console.log();
  }

  // Suggestions
  if (result.suggestions.length > 0) {
    console.log(chalk.bold.cyan('💡 Suggestions:'));
    console.log();

    for (const suggestion of result.suggestions) {
      const icon = suggestion.priority === 'high' ? '🔥' :
                   suggestion.priority === 'medium' ? '⚡' : '💭';

      console.log(`${icon} ${chalk.white(suggestion.message)}`);
      if (suggestion.details) {
        console.log(chalk.gray(`   ${suggestion.details.split('\n').join('\n   ')}`));
      }
      console.log();
    }
  } else if (!result.hasDuplicates) {
    console.log(chalk.green('✅ No duplicates! Your dependency tree is clean.'));
    console.log();
  }

  // Support message
  console.log(chalk.gray('─'.repeat(50)));
  console.log(chalk.gray('Solved dependency hell? Consider supporting:'));
  console.log(chalk.cyan('☕ https://buymeacoffee.com/willzhangfly'));
  console.log();
}

/**
 * Print list of all duplicates
 */
export function printDuplicatesList(duplicates: string[]): void {
  console.log();

  if (duplicates.length === 0) {
    console.log(chalk.green('✅ No duplicate packages found!'));
    console.log(chalk.gray('   Your dependency tree is clean.'));
  } else {
    console.log(chalk.bold.yellow(`📦 Found ${duplicates.length} packages with multiple versions:`));
    console.log();

    for (const pkg of duplicates) {
      console.log(chalk.yellow(`  • ${pkg}`));
    }

    console.log();
    console.log(chalk.gray('Run `dep-why <package-name>` to see details for a specific package.'));
  }

  console.log();
  console.log(chalk.gray('─'.repeat(50)));
  console.log(chalk.gray('Saved debugging time? Consider supporting:'));
  console.log(chalk.cyan('☕ https://buymeacoffee.com/willzhangfly'));
  console.log();
}

/**
 * Print JSON output
 */
export function printJsonResult(result: AnalysisResult): void {
  console.log(JSON.stringify(result, null, 2));
}
