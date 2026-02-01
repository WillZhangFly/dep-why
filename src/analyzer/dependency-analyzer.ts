import { execSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import type {
  AnalysisResult,
  DependencyPath,
  VersionInfo,
  Suggestion,
  ChainLink,
  NpmLsOutput,
  NpmDependency,
} from '../types/index.js';

/**
 * Run npm ls command and parse output
 */
function runNpmLs(packageName: string, cwd: string): NpmLsOutput | null {
  try {
    const output = execSync(`npm ls ${packageName} --json --all 2>/dev/null`, {
      cwd,
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024, // 50MB buffer for large projects
    });
    return JSON.parse(output);
  } catch (error: any) {
    // npm ls returns exit code 1 if there are peer dep issues, but still outputs JSON
    if (error.stdout) {
      try {
        return JSON.parse(error.stdout);
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Get package.json from project
 */
function getPackageJson(cwd: string): any {
  const pkgPath = join(cwd, 'package.json');
  if (!existsSync(pkgPath)) {
    throw new Error('package.json not found. Run this command in a Node.js project directory.');
  }
  return JSON.parse(readFileSync(pkgPath, 'utf-8'));
}

/**
 * Recursively find all instances of a package in the dependency tree
 */
function findPackageInstances(
  deps: Record<string, NpmDependency> | undefined,
  targetPackage: string,
  currentChain: ChainLink[],
  results: DependencyPath[]
): void {
  if (!deps) return;

  for (const [name, info] of Object.entries(deps)) {
    const newChain: ChainLink[] = [
      ...currentChain,
      { name, version: info.version },
    ];

    if (name === targetPackage) {
      results.push({
        version: info.version,
        chain: newChain,
        isDirect: currentChain.length === 0,
        requiredVersion: info.version,
      });
    }

    // Recurse into nested dependencies
    if (info.dependencies) {
      findPackageInstances(info.dependencies, targetPackage, newChain, results);
    }
  }
}

/**
 * Group paths by version
 */
function groupByVersion(paths: DependencyPath[]): Map<string, DependencyPath[]> {
  const grouped = new Map<string, DependencyPath[]>();

  for (const path of paths) {
    const existing = grouped.get(path.version) || [];
    existing.push(path);
    grouped.set(path.version, existing);
  }

  return grouped;
}

/**
 * Generate suggestions for resolving duplicates
 */
function generateSuggestions(
  packageName: string,
  versionInfos: VersionInfo[],
  packageJson: any
): Suggestion[] {
  const suggestions: Suggestion[] = [];

  if (versionInfos.length <= 1) {
    return suggestions;
  }

  // Sort versions (newest first)
  const sortedVersions = [...versionInfos].sort((a, b) =>
    compareVersions(b.version, a.version)
  );

  const newestVersion = sortedVersions[0].version;
  const oldestVersion = sortedVersions[sortedVersions.length - 1].version;

  // Check if direct dependency
  const directDep = versionInfos.find(v => v.isDirectDep);

  // Suggestion 1: npm dedupe
  suggestions.push({
    type: 'dedupe',
    priority: 'high',
    message: 'Run npm dedupe to reduce duplicates',
    details: 'npm dedupe attempts to simplify the dependency tree by moving packages up',
  });

  // Suggestion 2: Update outdated dependencies
  for (const versionInfo of versionInfos) {
    if (versionInfo.version !== newestVersion && !versionInfo.isDirectDep) {
      for (const path of versionInfo.paths) {
        if (path.chain.length > 0) {
          const parent = path.chain[path.chain.length - 1];
          suggestions.push({
            type: 'update',
            priority: 'medium',
            message: `Update ${parent.name} to a newer version`,
            details: `${parent.name}@${parent.version} requires ${packageName}@${versionInfo.version}. A newer version may support ${packageName}@${newestVersion}`,
          });
        }
      }
    }
  }

  // Suggestion 3: Use npm overrides (for npm 8.3+)
  if (versionInfos.length > 2) {
    suggestions.push({
      type: 'override',
      priority: 'low',
      message: 'Use npm overrides to force a single version',
      details: `Add to package.json:\n"overrides": {\n  "${packageName}": "${newestVersion}"\n}`,
    });
  }

  // Remove duplicate suggestions
  const uniqueSuggestions = suggestions.filter((s, i, arr) =>
    arr.findIndex(x => x.message === s.message) === i
  );

  return uniqueSuggestions.slice(0, 5); // Limit to 5 suggestions
}

/**
 * Simple version comparison (major.minor.patch)
 */
function compareVersions(a: string, b: string): number {
  const parseVersion = (v: string) => {
    const clean = v.replace(/^[^0-9]*/, '');
    const parts = clean.split('.').map(p => parseInt(p, 10) || 0);
    return parts;
  };

  const aParts = parseVersion(a);
  const bParts = parseVersion(b);

  for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
    const aVal = aParts[i] || 0;
    const bVal = bParts[i] || 0;
    if (aVal !== bVal) return aVal - bVal;
  }
  return 0;
}

/**
 * Analyze a package to find all versions and their dependency paths
 */
export function analyzePackage(packageName: string, cwd: string = process.cwd()): AnalysisResult {
  const packageJson = getPackageJson(cwd);
  const npmLsOutput = runNpmLs(packageName, cwd);

  if (!npmLsOutput) {
    return {
      packageName,
      versions: [],
      totalInstances: 0,
      hasDuplicates: false,
      suggestions: [],
    };
  }

  // Find all instances
  const allPaths: DependencyPath[] = [];

  // Check if it's a direct dependency
  const allDeps = {
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
  };

  if (allDeps[packageName]) {
    // Find the direct dependency in npm ls output
    if (npmLsOutput.dependencies?.[packageName]) {
      allPaths.push({
        version: npmLsOutput.dependencies[packageName].version,
        chain: [],
        isDirect: true,
        requiredVersion: allDeps[packageName],
      });
    }
  }

  // Find nested instances
  if (npmLsOutput.dependencies) {
    for (const [name, info] of Object.entries(npmLsOutput.dependencies)) {
      if (name !== packageName && info.dependencies) {
        findPackageInstances(
          info.dependencies,
          packageName,
          [{ name, version: info.version }],
          allPaths
        );
      }
    }
  }

  // Group by version
  const versionGroups = groupByVersion(allPaths);

  const versions: VersionInfo[] = [];
  for (const [version, paths] of versionGroups) {
    versions.push({
      version,
      paths,
      count: paths.length,
      isDirectDep: paths.some(p => p.isDirect),
    });
  }

  // Sort by count (most instances first)
  versions.sort((a, b) => b.count - a.count);

  const hasDuplicates = versions.length > 1;
  const suggestions = generateSuggestions(packageName, versions, packageJson);

  return {
    packageName,
    versions,
    totalInstances: allPaths.length,
    hasDuplicates,
    suggestions,
  };
}

/**
 * Find all packages with multiple versions
 */
export function findDuplicates(cwd: string = process.cwd()): string[] {
  try {
    const output = execSync('npm ls --json --all 2>/dev/null', {
      cwd,
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
    });

    const tree = JSON.parse(output);
    const versionMap = new Map<string, Set<string>>();

    function traverse(deps: Record<string, NpmDependency> | undefined): void {
      if (!deps) return;

      for (const [name, info] of Object.entries(deps)) {
        if (!versionMap.has(name)) {
          versionMap.set(name, new Set());
        }
        versionMap.get(name)!.add(info.version);

        if (info.dependencies) {
          traverse(info.dependencies);
        }
      }
    }

    traverse(tree.dependencies);

    // Find packages with multiple versions
    const duplicates: string[] = [];
    for (const [name, versions] of versionMap) {
      if (versions.size > 1) {
        duplicates.push(name);
      }
    }

    return duplicates.sort();
  } catch {
    return [];
  }
}
