// LLM facade & mock mode support (delegates live calls to active LLMProvider)
import { config, getActiveProvider } from '../config/index.js';
import type { ToolCall, AnthropicMessage, AnthropicResponse } from '@shared/types';
import type { Tool } from '../tools/index.js';
import { getLLMProvider, calculateCostUsd as calculateProviderCostUsd, type LLMChatResponse } from './llm/index.js';

export interface AnthropicToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

let mockWarningShown = false;

export function isMockMode(): boolean {
  if (process.env.MOCK_AGENTS !== undefined) {
    return process.env.MOCK_AGENTS.trim().toLowerCase() === 'true';
  }
  return config.MOCK_AGENTS;
}

export function warnIfMockMode(): void {
  if (isMockMode() && !mockWarningShown) {
    const BOLD_RED = '\x1b[1;31m';
    const BOLD_YELLOW = '\x1b[1;33m';
    const RESET = '\x1b[0m';
    console.warn(`\n${BOLD_RED}================================================================${RESET}`);
    console.warn(`${BOLD_YELLOW}  WARNING: MOCK MODE IS ON (MOCK_AGENTS=true)${RESET}`);
    console.warn(`${BOLD_YELLOW}  Using simulated agent responses instead of the real Anthropic API.${RESET}`);
    console.warn(`${BOLD_YELLOW}  Set MOCK_AGENTS=false to call the real Anthropic API.${RESET}`);
    console.warn(`${BOLD_RED}================================================================${RESET}\n`);
    mockWarningShown = true;
  }
}

export function calculateCostUsd(
  inputTokens: number,
  outputTokens: number,
  model = config.CLAUDE_MODEL,
  provider = getActiveProvider()
): number {
  return calculateProviderCostUsd(inputTokens, outputTokens, model, provider);
}

/**
 * Generate mock response based on system prompt
 */
function getMockResponse(systemPrompt: string, messages?: AnthropicMessage[]): { content: string; toolCalls: ToolCall[] } {
  const lastUserMsg = messages?.slice().reverse().find(m => m.role === 'user')?.content || '';

  // Product Manager mock
  if (systemPrompt.includes('Product Manager')) {
    return {
      content: JSON.stringify({
        requirements: [
          { id: 'req-1', description: 'User authentication (signup/login)', priority: 'HIGH' },
          { id: 'req-2', description: 'Project CRUD operations', priority: 'HIGH' },
          { id: 'req-3', description: 'Task management with due dates', priority: 'HIGH' },
          { id: 'req-4', description: 'Kanban board with drag-and-drop', priority: 'HIGH' },
          { id: 'req-5', description: 'Task completion tracking', priority: 'MEDIUM' },
        ],
        features: [
          { id: 'feat-1', name: 'Auth System', description: 'User registration and login with JWT', requirements: ['req-1'] },
          { id: 'feat-2', name: 'Project Management', description: 'Create, read, update, delete projects', requirements: ['req-2'] },
          { id: 'feat-3', name: 'Task Management', description: 'Tasks with titles, descriptions, due dates', requirements: ['req-3'] },
          { id: 'feat-4', name: 'Kanban Board', description: 'Drag-and-drop board with columns', requirements: ['req-4'] },
          { id: 'feat-5', name: 'Progress Tracking', description: 'Mark tasks complete, view statistics', requirements: ['req-5'] },
        ],
        tasks: [
          { id: 'task-1', title: 'Setup auth routes and middleware', description: 'POST /signup, POST /login, GET /me with JWT', featureId: 'feat-1', type: 'BACKEND', estimatedHours: 2 },
          { id: 'task-2', title: 'Create Project API endpoints', description: 'CRUD for projects', featureId: 'feat-2', type: 'API', estimatedHours: 2 },
          { id: 'task-3', title: 'Create Task API endpoints', description: 'CRUD for tasks with due dates', featureId: 'feat-3', type: 'API', estimatedHours: 2 },
          { id: 'task-4', title: 'Build Kanban board component', description: 'React component with drag-and-drop', featureId: 'feat-4', type: 'FRONTEND', estimatedHours: 4 },
          { id: 'task-5', title: 'Implement task completion', description: 'Toggle complete, show progress', featureId: 'feat-5', type: 'FRONTEND', estimatedHours: 1 },
          { id: 'task-6', title: 'Setup database schema', description: 'Prisma models for User, Project, Task', featureId: 'feat-1', type: 'DATABASE', estimatedHours: 1 },
          { id: 'task-7', title: 'Create shared types', description: 'TypeScript interfaces for API contracts', featureId: 'feat-1', type: 'CONFIG', estimatedHours: 1 },
        ],
      }, null, 2),
      toolCalls: [],
    };
  }

  // Reviewer mock (check first - returns JSON array of issues)
  if (systemPrompt.includes('Reviewer')) {
    return {
      content: JSON.stringify([
        { file: 'package.json', line: 1, problem: 'Missing required fields', suggestedFix: 'Add name, version, scripts', severity: 'warning' },
      ], null, 2),
      toolCalls: [],
    };
  }

  // Developer mock (check before Architect since Developer prompt mentions "Architect")
  if (systemPrompt.includes('Developer')) {
    if (
      lastUserMsg.includes('Files already in workspace (') &&
      !lastUserMsg.includes('Files already in workspace (0)') &&
      !lastUserMsg.includes('URGENT - Review Round')
    ) {
      return {
        content: 'DEVELOPMENT_COMPLETE',
        toolCalls: [],
      };
    }
    // Return multiple file writes in sequence
    const mockToolCalls = [
      { name: 'write_file', input: { path: 'package.json', content: JSON.stringify({
        name: 'teamforge-app',
        version: '1.0.0',
        private: true,
        scripts: {
          dev: 'vite',
          build: 'tsc && vite build',
          preview: 'vite preview',
          lint: 'eslint . --ext ts,tsx',
        },
        dependencies: {
          react: '^18.3.1',
          'react-dom': '^18.3.1',
          'react-router-dom': '^6.26.0',
          zustand: '^4.5.0',
          axios: '^1.7.0',
        },
        devDependencies: {
          '@types/react': '^18.3.0',
          '@types/react-dom': '^18.3.0',
          '@vitejs/plugin-react': '^4.3.0',
          typescript: '^5.5.0',
          vite: '^5.4.0',
          tailwindcss: '^3.4.0',
          postcss: '^8.4.0',
          autoprefixer: '^10.4.0',
          eslint: '^8.57.0',
          '@typescript-eslint/eslint-plugin': '^7.0.0',
          '@typescript-eslint/parser': '^7.0.0',
        },
      }, null, 2) } },
      { name: 'write_file', input: { path: 'tsconfig.json', content: JSON.stringify({
        compilerOptions: {
          target: 'ES2020',
          useDefineForClassFields: true,
          lib: ['ES2020', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          skipLibCheck: true,
          moduleResolution: 'bundler',
          allowImportingTsExtensions: true,
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          jsx: 'react-jsx',
          strict: true,
          noUnusedLocals: true,
          noUnusedParameters: true,
          noFallthroughCasesInSwitch: true,
        },
        include: ['src'],
        references: [{ path: './tsconfig.node.json' }],
      }, null, 2) } },
      { name: 'write_file', input: { path: 'tsconfig.node.json', content: JSON.stringify({
        compilerOptions: {
          composite: true,
          skipLibCheck: true,
          module: 'ESNext',
          moduleResolution: 'bundler',
          allowSyntheticDefaultImports: true,
        },
        include: ['vite.config.ts'],
      }, null, 2) } },
      { name: 'write_file', input: { path: 'vite.config.ts', content: `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
})` } },
      { name: 'write_file', input: { path: 'tailwind.config.js', content: `/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: {} },
  plugins: [],
}` } },
      { name: 'write_file', input: { path: 'postcss.config.js', content: `export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}` } },
      { name: 'write_file', input: { path: 'index.html', content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TeamForge App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>` } },
      { name: 'write_file', input: { path: 'src/main.tsx', content: `import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)` } },
      { name: 'write_file', input: { path: 'src/App.tsx', content: `import { useState } from 'react'

function App() {
  const [count, setCount] = useState(0)

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-4xl font-bold mb-4">TeamForge App</h1>
      <button onClick={() => setCount(count + 1)} className="bg-violet-600 hover:bg-violet-700 px-4 py-2 rounded">
        Count: {count}
      </button>
    </div>
  )
}

export default App` } },
      { name: 'write_file', input: { path: 'src/index.css', content: `@tailwind base;
@tailwind components;
@tailwind utilities;

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}` } },
    ];
    console.log('[MOCK] Returning toolCalls:', mockToolCalls.length);
    const result = {
      content: 'I will start implementing the project structure.',
      toolCalls: mockToolCalls,
    };
    console.log('[MOCK] Returning result:', JSON.stringify({ content: result.content, toolCallsCount: result.toolCalls.length }));
    return result;
  }

  // Architect mock
  if (systemPrompt.includes('Architect')) {
    return {
      content: JSON.stringify({
        techStack: {
          frontend: ['React 18', 'TypeScript', 'Vite', 'Tailwind CSS'],
          backend: ['Node.js', 'Express', 'Prisma ORM'],
          database: 'SQLite',
          auth: 'JWT with bcrypt',
          styling: 'Tailwind CSS',
          buildTool: 'Vite',
        },
        folderStructure: {
          root: {
            name: 'project-root',
            type: 'folder',
            children: [
              {
                name: 'frontend',
                type: 'folder',
                children: [
                  { name: 'src', type: 'folder', children: [
                    { name: 'components', type: 'folder' },
                    { name: 'hooks', type: 'folder' },
                    { name: 'pages', type: 'folder' },
                    { name: 'services', type: 'folder' },
                    { name: 'store', type: 'folder' },
                    { name: 'styles', type: 'folder' },
                    { name: 'types', type: 'folder' },
                    { name: 'App.tsx', type: 'file' },
                    { name: 'main.tsx', type: 'file' },
                  ]},
                  { name: 'package.json', type: 'file' },
                  { name: 'tsconfig.json', type: 'file' },
                  { name: 'vite.config.ts', type: 'file' },
                  { name: 'tailwind.config.js', type: 'file' },
                ],
              },
              {
                name: 'backend',
                type: 'folder',
                children: [
                  { name: 'src', type: 'folder', children: [
                    { name: 'routes', type: 'folder' },
                    { name: 'middleware', type: 'folder' },
                    { name: 'services', type: 'folder' },
                    { name: 'db', type: 'folder' },
                    { name: 'index.ts', type: 'file' },
                  ]},
                  { name: 'package.json', type: 'file' },
                  { name: 'tsconfig.json', type: 'file' },
                ],
              },
              { name: 'shared', type: 'folder', children: [
                { name: 'types.ts', type: 'file' },
              ]},
            ],
          },
        },
        dataModel: {
          entities: [
            { name: 'User', fields: [
              { name: 'id', type: 'string', required: true, unique: true },
              { name: 'email', type: 'string', required: true, unique: true },
              { name: 'passwordHash', type: 'string', required: true },
              { name: 'createdAt', type: 'DateTime', required: true },
              { name: 'updatedAt', type: 'DateTime', required: true },
            ]},
            { name: 'Project', fields: [
              { name: 'id', type: 'string', required: true, unique: true },
              { name: 'name', type: 'string', required: true },
              { name: 'description', type: 'string' },
              { name: 'ownerId', type: 'string', required: true },
              { name: 'createdAt', type: 'DateTime', required: true },
              { name: 'updatedAt', type: 'DateTime', required: true },
            ]},
            { name: 'Task', fields: [
              { name: 'id', type: 'string', required: true, unique: true },
              { name: 'title', type: 'string', required: true },
              { name: 'description', type: 'string' },
              { name: 'status', type: 'string', required: true },
              { name: 'dueDate', type: 'DateTime' },
              { name: 'projectId', type: 'string', required: true },
              { name: 'assigneeId', type: 'string' },
              { name: 'createdAt', type: 'DateTime', required: true },
              { name: 'updatedAt', type: 'DateTime', required: true },
            ]},
          ],
          relationships: [
            { from: 'Project', to: 'User', type: 'many-to-one', field: 'ownerId' },
            { from: 'Task', to: 'Project', type: 'many-to-one', field: 'projectId' },
            { from: 'Task', to: 'User', type: 'many-to-one', field: 'assigneeId' },
          ],
        },
        apiDesign: [
          { method: 'POST', path: '/api/auth/signup', description: 'Register new user', authRequired: false },
          { method: 'POST', path: '/api/auth/login', description: 'Login user', authRequired: false },
          { method: 'GET', path: '/api/auth/me', description: 'Get current user', authRequired: true },
          { method: 'POST', path: '/api/projects', description: 'Create project', authRequired: true },
          { method: 'GET', path: '/api/projects', description: 'List projects', authRequired: true },
          { method: 'GET', path: '/api/projects/:id', description: 'Get project', authRequired: true },
          { method: 'PUT', path: '/api/projects/:id', description: 'Update project', authRequired: true },
          { method: 'DELETE', path: '/api/projects/:id', description: 'Delete project', authRequired: true },
          { method: 'POST', path: '/api/tasks', description: 'Create task', authRequired: true },
          { method: 'GET', path: '/api/tasks', description: 'List tasks', authRequired: true },
          { method: 'GET', path: '/api/tasks/:id', description: 'Get task', authRequired: true },
          { method: 'PUT', path: '/api/tasks/:id', description: 'Update task', authRequired: true },
          { method: 'DELETE', path: '/api/tasks/:id', description: 'Delete task', authRequired: true },
          { method: 'PATCH', path: '/api/tasks/:id/status', description: 'Update task status', authRequired: true },
        ],
        dependencies: [
          { name: 'react', version: '^18.3.1', dev: false, reason: 'UI framework' },
          { name: 'react-dom', version: '^18.3.1', dev: false, reason: 'UI framework' },
          { name: 'react-router-dom', version: '^6.26.0', dev: false, reason: 'Routing' },
          { name: 'zustand', version: '^4.5.0', dev: false, reason: 'State management' },
          { name: 'axios', version: '^1.7.0', dev: false, reason: 'HTTP client' },
          { name: 'express', version: '^4.19.2', dev: false, reason: 'Backend framework' },
          { name: 'prisma', version: '^5.18.0', dev: true, reason: 'Database ORM' },
          { name: '@prisma/client', version: '^5.18.0', dev: false, reason: 'Database client' },
          { name: 'bcryptjs', version: '^2.4.3', dev: false, reason: 'Password hashing' },
          { name: 'jsonwebtoken', version: '^9.0.2', dev: false, reason: 'JWT auth' },
          { name: 'zod', version: '^3.23.8', dev: false, reason: 'Validation' },
          { name: 'tailwindcss', version: '^3.4.0', dev: true, reason: 'Styling' },
          { name: 'vite', version: '^5.4.0', dev: true, reason: 'Build tool' },
          { name: 'typescript', version: '^5.5.0', dev: true, reason: 'TypeScript' },
        ],
      }, null, 2),
      toolCalls: [],
    };
  }

  // Default mock
  return {
    content: 'Mock response',
    toolCalls: [],
  };
}

/**
 * Call the configured LLMProvider (Anthropic or Gemini) with mock fallback when MOCK_AGENTS=true
 */
export async function callLLMWithProvider(params: {
  messages: AnthropicMessage[];
  systemPrompt: string;
  tools?: Tool[];
  model?: string;
  maxRetries?: number;
}): Promise<LLMChatResponse> {
  if (isMockMode()) {
    warnIfMockMode();
    const mock = getMockResponse(params.systemPrompt, params.messages);
    return {
      content: mock.content,
      toolCalls: mock.toolCalls,
      usage: { inputTokens: 100, outputTokens: 200 },
      model: params.model || 'mock',
      provider: 'mock',
    };
  }

  const provider = getLLMProvider();
  return provider.chat({
    messages: params.messages,
    systemPrompt: params.systemPrompt,
    tools: params.tools,
    model: params.model,
    maxRetries: params.maxRetries,
  });
}

/**
 * Call LLM without tools (legacy wrapper)
 */
export async function callAnthropic(
  messages: AnthropicMessage[],
  systemPrompt: string,
  _tools?: ToolCall[],
  maxRetries = 2,
  model?: string
): Promise<AnthropicResponse> {
  const res = await callLLMWithProvider({ messages, systemPrompt, maxRetries, model });
  return {
    content: res.content,
    toolCalls: res.toolCalls,
    usage: res.usage,
  };
}

/**
 * Call LLM with tool definitions (legacy wrapper)
 */
export async function callAnthropicWithTools(
  messages: AnthropicMessage[],
  systemPrompt: string,
  availableTools: Array<Tool | AnthropicToolDefinition>,
  maxRetries = 2,
  model?: string
): Promise<{ content: string; toolCalls: ToolCall[]; usage: { inputTokens: number; outputTokens: number } }> {
  const tools = availableTools.filter((t): t is Tool => 'zodSchema' in t);
  const res = await callLLMWithProvider({ messages, systemPrompt, tools, maxRetries, model });
  return {
    content: res.content,
    toolCalls: res.toolCalls,
    usage: res.usage,
  };
}

/**
 * Track total tokens used in a run
 */
export class TokenTracker {
  private totalInput = 0;
  private totalOutput = 0;

  add(usage: { inputTokens: number; outputTokens: number }) {
    this.totalInput += usage.inputTokens;
    this.totalOutput += usage.outputTokens;
  }

  getTotal() {
    return {
      inputTokens: this.totalInput,
      outputTokens: this.totalOutput,
    };
  }
}