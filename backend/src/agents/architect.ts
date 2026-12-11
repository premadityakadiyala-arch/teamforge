// Architect agent - designs the technical architecture
import { BaseAgent } from './base.js';
import type { AgentContext, AgentResult, OrchestratorState } from '../orchestrator/types.js';
import { AgentRole, AgentStatus, SSEEventType } from '@shared/types';
import type { PlanOutput, ArchitectOutput, TechStack, FolderStructure, DataModel, ApiEndpoint, Dependency } from '@shared/types';
import { sseBroadcaster } from '../services/sse.js';
import { prisma } from '../db/index.js';

export class ArchitectAgent extends BaseAgent {
  constructor(runId: string, context: AgentContext, state: OrchestratorState) {
    super(AgentRole.ARCHITECT, runId, context, state);
  }

  protected getSystemPrompt(): string {
    return `You are the Architect. Your job is to:
1. Take the PM's plan and design the technical architecture
2. Create an ArchitectOutput with:
   - Tech stack (frontend, backend, database, auth, styling, build tool)
   - Folder structure (nested FolderNode tree)
   - Data model (entities with fields, relationships)
   - API design (endpoints with method, path, description, auth)
   - Dependencies (name, version, dev, reason)
2. Choose modern, appropriate technologies:
   - Frontend: React 18, TypeScript, Vite, Tailwind CSS
   - Backend: Node.js, Express, Prisma ORM
   - Database: SQLite (dev) / PostgreSQL (prod)
   - Auth: JWT with bcrypt
   - Styling: Tailwind CSS
   - Build tool: Vite
3. Design for maintainability and scalability
4. Match the folder structure to the features and tasks

Output ONLY valid JSON matching the ArchitectOutput type. Do not include any explanation or markdown.`;
  }

  async run(): Promise<AgentResult> {
    await this.emitStarted();

    if (!this.context.pmPlan) {
      throw new Error('No PM plan available for Architect');
    }

    const messages = this.buildMessages(`
PM Plan:
${JSON.stringify(this.context.pmPlan, null, 2)}

Design the technical architecture. Return ONLY valid JSON with this structure:
{
  "techStack": {
    "frontend": ["React 18", "TypeScript", "Vite", "Tailwind CSS"],
    "backend": ["Node.js", "Express", "Prisma ORM"],
    "database": "SQLite",
    "auth": "JWT with bcrypt",
    "styling": "Tailwind CSS",
    "buildTool": "Vite"
  },
  "folderStructure": {
    "root": {
      "name": "project-root",
      "type": "folder",
      "children": [
        {"name": "src", "type": "folder", "children": [
          {"name": "components", "type": "folder"},
          {"name": "hooks", "type": "folder"},
          {"name": "pages", "type": "folder"},
          {"name": "services", "type": "folder"},
          {"name": "store", "type": "folder"},
          {"name": "styles", "type": "folder"},
          {"name": "types", "type": "folder"},
          {"name": "App.tsx", "type": "file"},
          {"name": "main.tsx", "type": "file"}
        ]},
        {"name": "backend", "type": "folder", "children": [
          {"name": "src", "type": "folder", "children": [
            {"name": "routes", "type": "folder"},
            {"name": "middleware", "type": "folder"},
            {"name": "services", "type": "folder"},
            {"name": "db", "type": "folder"},
            {"name": "index.ts", "type": "file"}
          ]}
        ]},
        {"name": "shared", "type": "folder", "children": [
          {"name": "types.ts", "type": "file"}
        ]},
        {"name": "package.json", "type": "file"},
        {"name": "tsconfig.json", "type": "file"},
        {"name": "vite.config.ts", "type": "file"},
        {"name": "tailwind.config.js", "type": "file"}
      ]
    }
  },
  "dataModel": {
    "entities": [
      {"name": "User", "fields": [
        {"name": "id", "type": "string", "required": true, "unique": true},
        {"name": "email", "type": "string", "required": true, "unique": true},
        {"name": "passwordHash", "type": "string", "required": true},
        {"name": "createdAt", "type": "DateTime", "required": true},
        {"name": "updatedAt", "type": "DateTime", "required": true}
      ]}
    ],
    "relationships": []
  },
  "apiDesign": [
    {"method": "POST", "path": "/api/auth/signup", "description": "Register new user", "authRequired": false},
    {"method": "POST", "path": "/api/auth/login", "description": "Login user", "authRequired": false},
    {"method": "GET", "path": "/api/auth/me", "description": "Get current user", "authRequired": true}
  ],
  "dependencies": [
    {"name": "react", "version": "^18.3.1", "dev": false, "reason": "UI framework"},
    {"name": "express", "version": "^4.19.2", "dev": false, "reason": "Backend framework"},
    {"name": "prisma", "version": "^5.18.0", "dev": true, "reason": "Database ORM"}
  ]
}

Requirements:
- Use the exact tech stack above (React/TypeScript/Vite/Tailwind/Express/Prisma/SQLite/JWT)
- Folder structure must match the features and tasks from the plan
- Data model should include entities for the app's domain (not just User)
- API design should cover all features
- Dependencies should be realistic versions
- All IDs and names must be consistent
- No markdown, no explanations, just JSON`);

    try {
      const design = await this.callLLMWithCorrectiveRetry(messages, {
        validate: (response) => {
          const parsed = JSON.parse(this.extractJson(response.content)) as ArchitectOutput;

          // Validate design structure
          if (!parsed.techStack || !parsed.folderStructure || !parsed.dataModel || !parsed.apiDesign) {
            throw new Error('Invalid design structure: missing required fields (techStack, folderStructure, dataModel, apiDesign)');
          }
          return parsed;
        },
      });

      // Create agent message
      const message = {
        id: `msg-${Date.now()}`,
        runId: this.runId,
        agent: AgentRole.ARCHITECT,
        content: `Designed architecture with ${design.techStack.frontend.length} frontend techs, ${design.apiDesign.length} API endpoints, ${design.dataModel.entities.length} entities`,
        turn: this.context.currentTurn,
        createdAt: new Date().toISOString(),
      };

      // Update run with design
      await prisma.run.update({
        where: { id: this.runId },
        data: {
          architectDesign: JSON.stringify(design),
          status: 'ARCHITECTING',
        },
      });

      // Emit event
      sseBroadcaster.emit(this.runId, SSEEventType.AGENT_COMPLETED, { agent: AgentRole.ARCHITECT, output: design });

      // Create audit log
      await this.createAuditLog('PLAN_CREATED', 'LOW', { techStack: design.techStack, endpoints: design.apiDesign.length, entities: design.dataModel.entities.length });

      return {
        success: true,
        output: design,
        messages: [message as any],
        toolLogs: [],
        auditLogs: [],
        nextAgent: AgentRole.DEVELOPER,
        tokenUsage: this.getTokenUsage(),
      };
    } catch (error: any) {
      await this.emitFailed(error.message);
      throw error;
    }
  }
}