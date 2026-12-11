import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  TOOLS,
  zodToJsonSchema,
  toGeminiFunctionDeclaration,
  toGeminiFunctionDeclarations,
  toAnthropicToolSchema,
} from './index.js';

describe('Zod tool schema conversion', () => {
  it('converts Zod object with required, optional, default, enum, and integer fields to JSON Schema', () => {
    const sample = z.object({
      path: z.string().describe('Target path'),
      mode: z.enum(['read', 'write']).describe('Mode'),
      retries: z.number().int().default(2).optional().describe('Retry count'),
      tags: z.array(z.string()).optional(),
    });

    const jsonSchema = zodToJsonSchema(sample) as any;
    expect(jsonSchema.type).toBe('object');
    expect(jsonSchema.required).toEqual(['path', 'mode']);
    expect(jsonSchema.properties.path).toEqual({ type: 'string', description: 'Target path' });
    expect(jsonSchema.properties.mode).toEqual({
      type: 'string',
      enum: ['read', 'write'],
      description: 'Mode',
    });
    expect(jsonSchema.properties.retries).toEqual({
      type: 'integer',
      description: 'Retry count',
      default: 2,
    });
    expect(jsonSchema.properties.tags).toEqual({
      type: 'array',
      items: { type: 'string' },
    });
  });

  it('converts all registered tools to Gemini FunctionDeclarations and Anthropic tool schemas from one source', () => {
    const geminiDecls = toGeminiFunctionDeclarations(TOOLS);
    const anthropicDecls = TOOLS.map(toAnthropicToolSchema);

    expect(geminiDecls.map((d) => d.name)).toEqual(['write_file', 'run_checker', 'search_docs']);
    expect(anthropicDecls.map((d) => d.name)).toEqual(['write_file', 'run_checker', 'search_docs']);

    const writeFileGemini = toGeminiFunctionDeclaration(TOOLS[0]);
    expect(writeFileGemini.parametersJsonSchema).toEqual({
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path of the file to write' },
        content: { type: 'string', description: 'File content' },
      },
      required: ['path', 'content'],
    });

    const runCheckerGemini = geminiDecls[1];
    expect((runCheckerGemini.parametersJsonSchema as any).properties.language.enum).toEqual([
      'typescript',
      'tsx',
      'javascript',
      'json',
      'html',
      'css',
    ]);
  });
});
