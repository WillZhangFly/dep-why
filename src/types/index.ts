/**
 * Represents a dependency path from root to target package
 */
export interface DependencyPath {
  version: string;
  chain: ChainLink[];
  isDirect: boolean;
  requiredVersion: string;
}

/**
 * A single link in the dependency chain
 */
export interface ChainLink {
  name: string;
  version: string;
  requiredVersion?: string;
}

/**
 * Analysis result for a package
 */
export interface AnalysisResult {
  packageName: string;
  versions: VersionInfo[];
  totalInstances: number;
  hasDuplicates: boolean;
  suggestions: Suggestion[];
}

/**
 * Information about a specific version
 */
export interface VersionInfo {
  version: string;
  paths: DependencyPath[];
  count: number;
  isDirectDep: boolean;
}

/**
 * Suggestion for resolving duplicates
 */
export interface Suggestion {
  type: 'update' | 'remove' | 'override' | 'dedupe';
  priority: 'high' | 'medium' | 'low';
  message: string;
  details?: string;
}

/**
 * npm ls output structure
 */
export interface NpmLsOutput {
  name: string;
  version: string;
  dependencies?: Record<string, NpmDependency>;
}

export interface NpmDependency {
  version: string;
  resolved?: string;
  dependencies?: Record<string, NpmDependency>;
}

/**
 * CLI options
 */
export interface CliOptions {
  path: string;
  json: boolean;
  all: boolean;
}
