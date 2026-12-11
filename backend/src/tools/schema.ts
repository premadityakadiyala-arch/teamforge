// Shared schema helpers: convert Zod tool schemas to JSON Schema & Gemini FunctionDeclarations
import { z } from 'zod';
import type { FunctionDeclaration } from '@google/genai';

export interface ToolDefinition<TSchema extends z.ZodObject<any> = z.ZodObject<any>> {
  name: string;
  description: string;
  zodSchema: TSchema;
  inputSchema: Record<string, unknown>;
}

/**
 * Convert a Zod schema into a standard JSON Schema object.
 * Keeps tool definitions in a single Zod source of truth.
 */
export function zodToJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  const description = schema.description;

  if (schema instanceof z.ZodOptional) {
    const inner = zodToJsonSchema(schema.unwrap());
    return description ? { ...inner, description } : inner;
  }

  if (schema instanceof z.ZodDefault) {
    const inner = zodToJsonSchema(schema._def.innerType);
    return {
      ...inner,
      ...(description ? { description } : {}),
      default: schema._def.defaultValue(),
    };
  }

  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    const properties: Record<string, Record<string, unknown>> = {};
    const required: string[] = [];

    for (const [key, fieldSchema] of Object.entries(shape)) {
      properties[key] = zodToJsonSchema(fieldSchema);
      if (!(fieldSchema instanceof z.ZodOptional) && !(fieldSchema instanceof z.ZodDefault)) {
        required.push(key);
      }
    }

    const result: Record<string, unknown> = {
      type: 'object',
      properties,
    };
    if (required.length > 0) {
      result.required = required;
    }
    if (description) {
      result.description = description;
    }
    return result;
  }

  if (schema instanceof z.ZodString) {
    return {
      type: 'string',
      ...(description ? { description } : {}),
    };
  }

  if (schema instanceof z.ZodNumber) {
    const isInt = schema._def.checks?.some((c: any) => c.kind === 'int');
    return {
      type: isInt ? 'integer' : 'number',
      ...(description ? { description } : {}),
    };
  }

  if (schema instanceof z.ZodBoolean) {
    return {
      type: 'boolean',
      ...(description ? { description } : {}),
    };
  }

  if (schema instanceof z.ZodEnum) {
    return {
      type: 'string',
      enum: schema._def.values,
      ...(description ? { description } : {}),
    };
  }

  if (schema instanceof z.ZodArray) {
    return {
      type: 'array',
      items: zodToJsonSchema(schema.element),
      ...(description ? { description } : {}),
    };
  }

  return {
    type: 'string',
    ...(description ? { description } : {}),
  };
}

/**
 * Convert a Zod-backed tool definition to a Gemini FunctionDeclaration.
 */
export function toGeminiFunctionDeclaration(tool: ToolDefinition): FunctionDeclaration {
  return {
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: zodToJsonSchema(tool.zodSchema),
  };
}

/**
 * Convert a list of Zod-backed tools to Gemini FunctionDeclarations.
 */
export function toGeminiFunctionDeclarations(tools: ToolDefinition[]): FunctionDeclaration[] {
  return tools.map(toGeminiFunctionDeclaration);
}

/**
 * Convert a Zod-backed tool definition to Anthropic tool format.
 */
export function toAnthropicToolSchema(tool: ToolDefinition): {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
} {
  return {
    name: tool.name,
    description: tool.description,
    input_schema: zodToJsonSchema(tool.zodSchema),
  };
}
