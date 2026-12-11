// Tool registry - all available tools for agents
import { writeFileTool, executeWriteFile } from './writeFile.js';
import { runCheckerTool, executeRunChecker } from './runChecker.js';
import { searchDocsTool, executeSearchDocs } from './searchDocs.js';
import type { ToolDefinition } from './schema.js';

export type Tool = ToolDefinition;
export {
  zodToJsonSchema,
  toGeminiFunctionDeclaration,
  toGeminiFunctionDeclarations,
  toAnthropicToolSchema,
  type ToolDefinition,
} from './schema.js';

export type ToolExecutor<TInput = any, TOutput = any> = (
  runId: string,
  input: TInput
) => Promise<TOutput>;

export const TOOLS: Tool[] = [
  writeFileTool,
  runCheckerTool,
  searchDocsTool,
];

export const TOOL_EXECUTORS: Record<string, ToolExecutor> = {
  write_file: executeWriteFile,
  run_checker: executeRunChecker,
  search_docs: executeSearchDocs,
};

export function getTool(name: string): Tool | undefined {
  return TOOLS.find(t => t.name === name);
}

export function getToolExecutor(name: string): ToolExecutor | undefined {
  return TOOL_EXECUTORS[name];
}

export function getAllTools(): Tool[] {
  return TOOLS;
}
