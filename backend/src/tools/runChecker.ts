// Run checker tool - TypeScript/ESLint validation
import { z } from 'zod';
import { workspaceService } from '../workspace/index.js';
import { zodToJsonSchema, type ToolDefinition } from './schema.js';
import type { RunCheckerInput, RunCheckerOutput, CheckError, CheckWarning } from '@shared/types';
import * as fs from 'fs/promises';
import * as path from 'path';
import { spawn } from 'child_process';

export const runCheckerSchema = z.object({
  path: z.string().min(1).describe('Workspace path to check'),
  language: z
    .enum(['typescript', 'tsx', 'javascript', 'json', 'html', 'css'])
    .optional()
    .describe('Language to check'),
});

export type RunCheckerTool = ToolDefinition<typeof runCheckerSchema>;

export async function executeRunChecker(
  runId: string,
  input: RunCheckerInput
): Promise<RunCheckerOutput> {
  const workspacePath = workspaceService.getWorkspacePath(runId);
  const targetPath = path.join(workspacePath, input.path);

  const errors: CheckError[] = [];
  const warnings: CheckWarning[] = [];

  // Check if workspace exists
  try {
    await fs.access(workspacePath);
  } catch {
    return {
      success: true,
      errors: [],
      warnings: [{ file: '.', line: 0, column: 0, message: 'Workspace not found', rule: 'workspace' }],
    };
  }

  // Check if it's a valid project directory (has package.json or tsconfig.json)
  const hasPackageJson = await fs.access(path.join(workspacePath, 'package.json')).then(() => true).catch(() => false);
  const hasTsConfig = await fs.access(path.join(workspacePath, 'tsconfig.json')).then(() => true).catch(() => false);

  if (!hasPackageJson && !hasTsConfig) {
    return {
      success: true,
      errors: [],
      warnings: [{ file: '.', line: 0, column: 0, message: 'Not a valid project directory (no package.json or tsconfig.json)', rule: 'workspace' }],
    };
  }

  // Run TypeScript check only if tsconfig exists and local typescript binary is installed
  const hasLocalTsc = await fs.access(path.join(workspacePath, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc')).then(() => true).catch(() => false);
  if ((input.language === 'typescript' || input.language === 'tsx') && hasTsConfig && hasLocalTsc) {
    const tsResult = await runTypeScriptCheck(workspacePath);
    errors.push(...tsResult.errors);
    warnings.push(...tsResult.warnings);
  }

  // Run ESLint check only if local eslint binary is installed
  const hasLocalEslint = await fs.access(path.join(workspacePath, 'node_modules', '.bin', process.platform === 'win32' ? 'eslint.cmd' : 'eslint')).then(() => true).catch(() => false);
  if (hasLocalEslint) {
    const eslintResult = await runESLintCheck(workspacePath);
    errors.push(...eslintResult.errors);
    warnings.push(...eslintResult.warnings);
  }

  return {
    success: errors.length === 0,
    errors,
    warnings,
  };
}

async function runTypeScriptCheck(workspacePath: string): Promise<{ errors: CheckError[]; warnings: CheckWarning[] }> {
  const errors: CheckError[] = [];
  const warnings: CheckWarning[] = [];

  return new Promise((resolve) => {
    const proc = spawn('npx', ['tsc', '--noEmit'], {
      cwd: workspacePath,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: true,
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code !== 0 && stdout) {
        // Parse TypeScript output
        const lines = stdout.split('\n');
        for (const line of lines) {
          const match = line.match(/^(.+)\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):\s+(.+)$/);
          if (match) {
            const [, file, lineNum, colNum, severity, rule, message] = match;
            const relativeFile = path.relative(workspacePath, file);
            if (severity === 'error') {
              errors.push({
                file: relativeFile,
                line: parseInt(lineNum),
                column: parseInt(colNum),
                message,
                rule,
                severity: 'error',
              });
            } else {
              warnings.push({
                file: relativeFile,
                line: parseInt(lineNum),
                column: parseInt(colNum),
                message,
                rule,
              });
            }
          }
        }
      }
      resolve({ errors, warnings });
    });
  });
}

async function runESLintCheck(workspacePath: string): Promise<{ errors: CheckError[]; warnings: CheckWarning[] }> {
  const errors: CheckError[] = [];
  const warnings: CheckWarning[] = [];

  // Check if ESLint config exists
  const eslintConfigPaths = [
    '.eslintrc.js',
    '.eslintrc.cjs',
    '.eslintrc.json',
    'eslint.config.js',
    'eslint.config.mjs',
  ];

  let hasConfig = false;
  for (const configPath of eslintConfigPaths) {
    try {
      await fs.access(path.join(workspacePath, configPath));
      hasConfig = true;
      break;
    } catch {
      // Config not found, continue
    }
  }

  if (!hasConfig) {
    return { errors, warnings };
  }

  return new Promise((resolve) => {
    const proc = spawn('npx', ['eslint', '.', '--format', 'json'], {
      cwd: workspacePath,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: true,
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (stdout) {
        try {
          const results = JSON.parse(stdout);
          for (const result of results) {
            const relativeFile = path.relative(workspacePath, result.filePath);
            for (const message of result.messages) {
              if (message.severity === 2) {
                errors.push({
                  file: relativeFile,
                  line: message.line || 1,
                  column: message.column || 1,
                  message: message.message,
                  rule: message.ruleId,
                  severity: 'error',
                });
              } else if (message.severity === 1) {
                warnings.push({
                  file: relativeFile,
                  line: message.line || 1,
                  column: message.column || 1,
                  message: message.message,
                  rule: message.ruleId,
                });
              }
            }
          }
        } catch {
          // Ignore parse errors
        }
      }
      resolve({ errors, warnings });
    });
  });
}

export const runCheckerTool: RunCheckerTool = {
  name: 'run_checker',
  description: 'Run TypeScript and ESLint checks on the workspace',
  zodSchema: runCheckerSchema,
  inputSchema: zodToJsonSchema(runCheckerSchema),
};