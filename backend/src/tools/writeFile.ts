// Write file tool for agents
import { z } from 'zod';
import { workspaceService } from '../workspace/index.js';
import { zodToJsonSchema, type ToolDefinition } from './schema.js';
import type { WriteFileInput, WriteFileOutput } from '@shared/types';

export const writeFileSchema = z.object({
  path: z.string().min(1).describe('Relative path of the file to write'),
  content: z.string().describe('File content'),
});

export type WriteFileTool = ToolDefinition<typeof writeFileSchema>;

export async function executeWriteFile(
  runId: string,
  input: WriteFileInput
): Promise<WriteFileOutput> {
  const parsed = writeFileSchema.parse(input);
  console.log('[TOOL] write_file called for:', parsed.path, 'runId:', runId);
  const result = await workspaceService.writeFile(runId, parsed.path, parsed.content);
  console.log('[TOOL] write_file result:', result);
  return {
    success: result.success,
    path: parsed.path,
    size: result.size,
  };
}

export const writeFileTool: WriteFileTool = {
  name: 'write_file',
  description: 'Write a file to the workspace',
  zodSchema: writeFileSchema,
  inputSchema: zodToJsonSchema(writeFileSchema),
};
