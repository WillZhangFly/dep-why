/**
 * dep-why
 * Understand why you have multiple versions of a package
 */

// Types
export type {
  DependencyPath,
  ChainLink,
  AnalysisResult,
  VersionInfo,
  Suggestion,
  CliOptions,
} from './types/index.js';

// Analyzer
export { analyzePackage, findDuplicates } from './analyzer/dependency-analyzer.js';
