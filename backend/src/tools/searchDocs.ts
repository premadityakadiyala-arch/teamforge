// Search docs tool for agents
import { z } from 'zod';
import { zodToJsonSchema, type ToolDefinition } from './schema.js';
import type { SearchDocsInput, SearchDocsOutput, SearchResult } from '@shared/types';

export const searchDocsSchema = z.object({
  query: z.string().min(1).describe('Search query'),
  maxResults: z.number().int().default(5).optional().describe('Maximum number of results'),
});

export type SearchDocsTool = ToolDefinition<typeof searchDocsSchema>;

// Mock documentation database for common web development topics
const DOC_DATABASE: Record<string, SearchResult[]> = {
  'react': [
    { title: 'React Documentation', url: 'https://react.dev', snippet: 'Official React documentation with hooks, components, and best practices' },
    { title: 'React Router', url: 'https://reactrouter.com', snippet: 'Client-side routing for React applications' },
  ],
  'express': [
    { title: 'Express.js Guide', url: 'https://expressjs.com', snippet: 'Fast, unopinionated, minimalist web framework for Node.js' },
  ],
  'sqlite': [
    { title: 'SQLite Documentation', url: 'https://sqlite.org/docs.html', snippet: 'Self-contained, serverless, zero-configuration SQL database engine' },
  ],
  'prisma': [
    { title: 'Prisma ORM', url: 'https://www.prisma.io/docs', snippet: 'Next-generation ORM for Node.js and TypeScript' },
  ],
  'tailwind': [
    { title: 'Tailwind CSS', url: 'https://tailwindcss.com/docs', snippet: 'Utility-first CSS framework for rapid UI development' },
  ],
  'typescript': [
    { title: 'TypeScript Handbook', url: 'https://www.typescriptlang.org/docs', snippet: 'Official TypeScript documentation and language reference' },
  ],
  'vite': [
    { title: 'Vite Documentation', url: 'https://vitejs.dev/guide', snippet: 'Next generation frontend tooling' },
  ],
  'zustand': [
    { title: 'Zustand', url: 'https://github.com/pmndrs/zustand', snippet: 'Simple, fast, and scalable state management' },
  ],
  'framer-motion': [
    { title: 'Framer Motion', url: 'https://www.framer.com/motion', snippet: 'Production-ready motion library for React' },
  ],
  'lucide': [
    { title: 'Lucide Icons', url: 'https://lucide.dev', snippet: 'Beautiful & consistent icon toolkit' },
  ],
  'jwt': [
    { title: 'JSON Web Tokens', url: 'https://jwt.io/introduction', snippet: 'Open standard for securely transmitting information between parties' },
  ],
  'bcrypt': [
    { title: 'bcrypt.js', url: 'https://github.com/dcodeIO/bcrypt.js', snippet: 'Password hashing library for Node.js' },
  ],
};

export async function executeSearchDocs(
  runId: string,
  input: SearchDocsInput
): Promise<SearchDocsOutput> {
  const query = input.query.toLowerCase();
  const maxResults = input.maxResults || 5;
  const results: SearchResult[] = [];

  // Search in mock database
  for (const [key, docs] of Object.entries(DOC_DATABASE)) {
    if (query.includes(key) || key.includes(query)) {
      results.push(...docs);
    }
  }

  // If no specific matches, return general results
  if (results.length === 0) {
    for (const docs of Object.values(DOC_DATABASE)) {
      results.push(...docs.slice(0, 2));
    }
  }

  return {
    results: results.slice(0, maxResults),
  };
}

export const searchDocsTool: SearchDocsTool = {
  name: 'search_docs',
  description: 'Search documentation for APIs, libraries, or best practices',
  zodSchema: searchDocsSchema,
  inputSchema: zodToJsonSchema(searchDocsSchema),
};