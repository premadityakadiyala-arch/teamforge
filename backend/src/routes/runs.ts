// Runs routes - CRUD operations for agent runs
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../db/index.js';
import { authMiddleware, optionalAuthMiddleware } from '../auth/index.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { config } from '../config/index.js';
import type { Run, PlanOutput } from '@shared/types';
import { RunStatus } from '@shared/types';
import { sseBroadcaster } from '../services/sse.js';
import { startOrchestrator } from '../orchestrator/index.js';

const router = Router();

// Validation schemas
const createRunSchema = z.object({
  idea: z.string().min(10).max(5000),
});

const approvePlanSchema = z.object({
  plan: z.custom<PlanOutput>(),
});

const updateRunSchema = z.object({
  status: z.nativeEnum(RunStatus).optional(),
  currentTurn: z.number().int().optional(),
  reviewRounds: z.number().int().optional(),
  pmPlan: z.unknown().optional(),
  architectDesign: z.unknown().optional(),
  workspacePath: z.string().optional(),
  finalZipPath: z.string().optional(),
  summary: z.string().optional(),
});

// POST /api/runs - Create a new run
router.post('/', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const { idea } = createRunSchema.parse(req.body);
  const userId = req.user!.userId;

  const run = await prisma.run.create({
    data: {
      userId,
      idea,
      status: 'PENDING',
    },
  });

  // Create SSE endpoint URL
  const sseUrl = `/api/runs/${run.id}/stream`;

  res.status(201).json({
    run,
    sseUrl,
  });
}));

// GET /api/runs - List user's runs (history)
router.get('/', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;

  const [runs, total] = await Promise.all([
    prisma.run.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        messages: { orderBy: { turn: 'asc' } },
        toolLogs: { orderBy: { createdAt: 'asc' } },
      },
    }),
    prisma.run.count({ where: { userId } }),
  ]);

  res.json({ runs, total, page, limit, totalPages: Math.ceil(total / limit) });
}));

// GET /api/runs/:id - Get a single run with all details
router.get('/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const runId = req.params.id;

  const run = await prisma.run.findFirst({
    where: { id: runId, userId },
    include: {
      messages: { orderBy: { turn: 'asc' } },
      toolLogs: { orderBy: { createdAt: 'asc' } },
      auditLogs: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!run) {
    throw new AppError(404, 'Run not found', 'RUN_NOT_FOUND');
  }

  res.json({ run });
}));

// PUT /api/runs/:id/approve - Approve the PM plan and start orchestration
router.put('/:id/approve', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const runId = req.params.id;
  const { plan } = approvePlanSchema.parse(req.body);

  const run = await prisma.run.findFirst({
    where: { id: runId, userId },
  });

  if (!run) {
    throw new AppError(404, 'Run not found', 'RUN_NOT_FOUND');
  }

  if (run.status !== 'PENDING' && run.status !== 'PLANNING') {
    throw new AppError(400, 'Run cannot be approved in current state', 'INVALID_STATE');
  }

  // Update run with approved plan
  const updatedRun = await prisma.run.update({
    where: { id: runId },
    data: {
      pmPlan: plan as any,
      status: 'ARCHITECTING',
    },
  });

  // Create audit log
  await prisma.auditLog.create({
    data: {
      runId,
      action: 'PLAN_APPROVED',
      riskLevel: 'MEDIUM',
      details: JSON.stringify({ plan }),
      approved: true,
      approvedBy: userId,
    },
  });

  // Emit plan approved event
  sseBroadcaster.emitPlanApproved(runId);

  // Trigger orchestrator in background (non-blocking)
  startOrchestrator(runId).catch(err => {
    console.error(`Orchestrator failed for run ${runId}:`, err);
    sseBroadcaster.emitRunFailed(runId, err.message);
  });

  res.json({ run: updatedRun });
}));

// POST /api/runs/:id/stop - Stop a running run
router.post('/:id/stop', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const runId = req.params.id;

  const run = await prisma.run.findFirst({
    where: { id: runId, userId },
  });

  if (!run) {
    throw new AppError(404, 'Run not found', 'RUN_NOT_FOUND');
  }

  if (['COMPLETED', 'FAILED', 'STOPPED'].includes(run.status)) {
    throw new AppError(400, 'Run already finished', 'ALREADY_FINISHED');
  }

  const updatedRun = await prisma.run.update({
    where: { id: runId },
    data: { status: 'STOPPED' },
  });

  // Create audit log
  await prisma.auditLog.create({
    data: {
      runId,
      action: 'RUN_STOPPED',
      riskLevel: 'HIGH',
      details: JSON.stringify({ previousStatus: run.status }),
      approved: true,
      approvedBy: userId,
    },
  });

  res.json({ run: updatedRun });
}));

// GET /api/runs/:id/stream - SSE endpoint for live updates
router.get('/:id/stream', optionalAuthMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const runId = req.params.id;
  const userId = req.user?.userId;

  // Verify access
  const run = await prisma.run.findFirst({
    where: { id: runId },
  });

  if (!run) {
    res.status(404).json({ error: 'Run not found' });
    return;
  }

  if (run.userId !== userId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Register with broadcaster
  sseBroadcaster.addClient(runId, res);

  // Send initial connection event
  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', runId, timestamp: new Date().toISOString() })}\n\n`);

  // Send periodic heartbeat
  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 30000);

  // Clean up on client disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    sseBroadcaster.removeClient(runId, res);
  });
}));

export default router;