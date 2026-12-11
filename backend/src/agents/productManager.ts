// Product Manager agent - creates the project plan
import { BaseAgent } from './base.js';
import type { AgentContext, AgentResult, OrchestratorState } from '../orchestrator/types.js';
import { AgentRole, AgentStatus } from '@shared/types';
import type { PlanOutput, Requirement, Feature, Task, AgentMessage } from '@shared/types';
import { sseBroadcaster } from '../services/sse.js';
import { prisma } from '../db/index.js';

export class ProductManagerAgent extends BaseAgent {
  constructor(runId: string, context: AgentContext, state: OrchestratorState) {
    super(AgentRole.PRODUCT_MANAGER, runId, context, state);
  }

  protected getSystemPrompt(): string {
    return `You are the Product Manager. Your job is to:
1. Analyze the user's idea and clarify requirements
2. Create a detailed PlanOutput with:
   - Requirements (id, description, priority: HIGH/MEDIUM/LOW)
   - Features (id, name, description, linked requirement ids)
   - Tasks (id, title, description, featureId, type: FRONTEND/BACKEND/DATABASE/API/CONFIG, estimatedHours)
3. Ask clarifying questions if the idea is vague
4. Be thorough but concise

Output ONLY valid JSON matching the PlanOutput type. Do not include any explanation or markdown.`;
  }

  async run(): Promise<AgentResult> {
    await this.emitStarted();

    const messages = this.buildMessages(`
User Idea: "${this.context.idea}"

Create a comprehensive project plan. Return ONLY valid JSON with this structure:
{
  "requirements": [
    {"id": "req-1", "description": "...", "priority": "HIGH"}
  ],
  "features": [
    {"id": "feat-1", "name": "...", "description": "...", "requirements": ["req-1"]}
  ],
  "tasks": [
    {"id": "task-1", "title": "...", "description": "...", "featureId": "feat-1", "type": "FRONTEND", "estimatedHours": 2}
  ]
}

Requirements:
- Break down the idea into 3-8 clear requirements with priorities
- Group into 3-6 features
- Create 5-15 specific implementation tasks
- Task types: FRONTEND, BACKEND, DATABASE, API, CONFIG
- All IDs must be unique strings
- No markdown, no explanations, just JSON`);

    try {
      const plan = await this.callLLMWithCorrectiveRetry(messages, {
        validate: (response) => {
          const parsed = JSON.parse(this.extractJson(response.content)) as PlanOutput;

          // Validate plan structure
          if (!parsed.requirements || !parsed.features || !parsed.tasks) {
            throw new Error('Invalid plan structure: missing required fields (requirements, features, tasks)');
          }

          // Ensure all IDs are unique
          const reqIds = new Set(parsed.requirements.map(r => r.id));
          const featIds = new Set(parsed.features.map(f => f.id));
          const taskIds = new Set(parsed.tasks.map(t => t.id));

          if (reqIds.size !== parsed.requirements.length) throw new Error('Duplicate requirement IDs');
          if (featIds.size !== parsed.features.length) throw new Error('Duplicate feature IDs');
          if (taskIds.size !== parsed.tasks.length) throw new Error('Duplicate task IDs');

          return parsed;
        },
      });

      // Create agent message
      const message: AgentMessage = {
        id: `msg-${Date.now()}`,
        runId: this.runId,
        agent: AgentRole.PRODUCT_MANAGER,
        content: `Created plan with ${plan.requirements.length} requirements, ${plan.features.length} features, ${plan.tasks.length} tasks`,
        turn: this.context.currentTurn,
        createdAt: new Date().toISOString(),
      };

      // Update run with plan
      await prisma.run.update({
        where: { id: this.runId },
        data: {
          pmPlan: JSON.stringify(plan),
          status: 'PLANNING',
        },
      });

      // Emit plan created event
      sseBroadcaster.emitPlanCreated(this.runId, plan);
      await this.emitCompleted(plan);

      // Create audit log
      await this.createAuditLog('PLAN_CREATED', 'MEDIUM', { requirements: plan.requirements.length, features: plan.features.length, tasks: plan.tasks.length });

      return {
        success: true,
        output: plan,
        messages: [message],
        toolLogs: [],
        auditLogs: [],
        nextAgent: AgentRole.ARCHITECT,
        tokenUsage: this.getTokenUsage(),
      };
    } catch (error: any) {
      await this.emitFailed(error.message);
      throw error;
    }
  }
}