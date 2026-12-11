// SSE event broadcaster for real-time updates to frontend
import { SSEEvent, SSEEventType } from '@shared/types';

interface SSEClient {
  res: any;
  runId: string;
}

class SSEBroadcaster {
  private clients: Map<string, SSEClient[]> = new Map();

  /**
   * Register a new SSE connection
   */
  addClient(runId: string, res: any): void {
    if (!this.clients.has(runId)) {
      this.clients.set(runId, []);
    }
    this.clients.get(runId)!.push({ res, runId });
  }

  /**
   * Remove a client connection
   */
  removeClient(runId: string, res: any): void {
    const clients = this.clients.get(runId);
    if (!clients) return;

    const index = clients.findIndex(c => c.res === res);
    if (index !== -1) {
      clients.splice(index, 1);
    }

    if (clients.length === 0) {
      this.clients.delete(runId);
    }
  }

  /**
   * Broadcast an event to all clients watching a run
   */
  broadcast(runId: string, event: SSEEvent): void {
    const clients = this.clients.get(runId);
    if (!clients || clients.length === 0) return;

    const data = `data: ${JSON.stringify(event)}\n\n`;

    for (const client of clients) {
      try {
        client.res.write(data);
      } catch {
        // Client disconnected, remove it
        this.removeClient(runId, client.res);
      }
    }
  }

  /**
   * Broadcast a simple event type with data
   */
  emit(runId: string, type: SSEEventType, data: unknown): void {
    this.broadcast(runId, {
      type,
      timestamp: new Date().toISOString(),
      data,
    });
  }

  /**
   * Emit agent started event
   */
  emitAgentStarted(runId: string, agent: string): void {
    this.emit(runId, SSEEventType.AGENT_STARTED, { agent });
  }

  /**
   * Emit agent completed event
   */
  emitAgentCompleted(runId: string, agent: string, output?: any): void {
    this.emit(runId, SSEEventType.AGENT_COMPLETED, { agent, output });
  }

  /**
   * Emit agent failed event
   */
  emitAgentFailed(runId: string, agent: string, error: string): void {
    this.emit(runId, SSEEventType.AGENT_FAILED, { agent, error });
  }

  /**
   * Emit tool called event
   */
  emitToolCalled(runId: string, agent: string, toolName: string, input: any): void {
    this.emit(runId, SSEEventType.TOOL_CALLED, { agent, toolName, input });
  }

  /**
   * Emit tool completed event
   */
  emitToolCompleted(runId: string, agent: string, toolName: string, output: any, durationMs: number): void {
    this.emit(runId, SSEEventType.TOOL_COMPLETED, { agent, toolName, output, durationMs });
  }

  /**
   * Emit tool failed event
   */
  emitToolFailed(runId: string, agent: string, toolName: string, error: string, durationMs: number): void {
    this.emit(runId, SSEEventType.TOOL_FAILED, { agent, toolName, error, durationMs });
  }

  /**
   * Emit plan created event
   */
  emitPlanCreated(runId: string, plan: any): void {
    this.emit(runId, SSEEventType.PLAN_CREATED, { plan });
  }

  /**
   * Emit plan approved event
   */
  emitPlanApproved(runId: string): void {
    this.emit(runId, SSEEventType.PLAN_APPROVED, {});
  }

  /**
   * Emit review started event
   */
  emitReviewStarted(runId: string, round: number): void {
    this.emit(runId, SSEEventType.REVIEW_STARTED, { round });
  }

  /**
   * Emit review completed event
   */
  emitReviewCompleted(runId: string, issuesFound: number): void {
    this.emit(runId, SSEEventType.REVIEW_COMPLETED, { issuesFound });
  }

  /**
   * Emit review issues found event
   */
  emitReviewIssuesFound(runId: string, issues: any[]): void {
    this.emit(runId, SSEEventType.REVIEW_ISSUES_FOUND, { issues });
  }

  /**
   * Emit fix started event
   */
  emitFixStarted(runId: string, issues: any[]): void {
    this.emit(runId, SSEEventType.FIX_STARTED, { issues });
  }

  /**
   * Emit fix completed event
   */
  emitFixCompleted(runId: string, fixed: boolean): void {
    this.emit(runId, SSEEventType.FIX_COMPLETED, { fixed });
  }

  /**
   * Emit ZIP created event
   */
  emitZipCreated(runId: string, path: string): void {
    this.emit(runId, SSEEventType.ZIP_CREATED, { path });
  }

  /**
   * Emit run completed event
   */
  emitRunCompleted(runId: string, summary: string): void {
    this.emit(runId, SSEEventType.RUN_COMPLETED, { summary });
  }

  /**
   * Emit run failed event
   */
  emitRunFailed(runId: string, error: string): void {
    this.emit(runId, SSEEventType.RUN_FAILED, { error });
  }

  /**
   * Emit run stopped event
   */
  emitRunStopped(runId: string): void {
    this.emit(runId, SSEEventType.RUN_STOPPED, {});
  }

  /**
   * Emit error event
   */
  emitError(runId: string, error: string): void {
    this.emit(runId, SSEEventType.ERROR, { error });
  }

  /**
   * Get number of connected clients for a run
   */
  getClientCount(runId: string): number {
    return this.clients.get(runId)?.length ?? 0;
  }

  /**
   * Check if any clients are connected for a run
   */
  hasClients(runId: string): boolean {
    return (this.clients.get(runId)?.length ?? 0) > 0;
  }
}

export const sseBroadcaster = new SSEBroadcaster();