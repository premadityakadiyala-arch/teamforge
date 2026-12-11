// CLI test script to run a complete pipeline test
import { config, getActiveProvider, getModelForAgent, getTurnDelayMs } from '../src/config/index.js';
import { prisma } from '../src/db/index.js';
import { hashPassword } from '../src/auth/index.js';
import { startOrchestrator } from '../src/orchestrator/index.js';
import { isMockMode, warnIfMockMode } from '../src/services/anthropic.js';

async function main() {
  const cliIdea = process.argv.slice(2).join(' ').trim();
  const testIdea = cliIdea || 'a todo app with categories and due dates';

  const provider = getActiveProvider();
  console.log('🚀 Starting TeamForge pipeline test...\n');
  console.log(`   🔌 Provider: ${provider}`);
  console.log(`   🤖 Default model: ${provider === 'gemini' ? config.GEMINI_MODEL : config.CLAUDE_MODEL}`);
  console.log(`   🤖 Agent models: PM=${getModelForAgent('PRODUCT_MANAGER')}, ARCH=${getModelForAgent('ARCHITECT')}, DEV=${getModelForAgent('DEVELOPER')}, REV=${getModelForAgent('REVIEWER')}`);
  console.log(`   ⏱️  Turn delay: ${getTurnDelayMs(isMockMode())}ms`);
  console.log(`   🧪 MOCK_AGENTS: ${isMockMode()}`);
  warnIfMockMode();

  // 1. Create test user
  console.log('1. Creating test user...');
  const testEmail = `test-${Date.now()}@teamforge.dev`;
  const passwordHash = await hashPassword('testpassword123');

  const user = await prisma.user.create({
    data: { email: testEmail, passwordHash },
  });
  console.log(`   ✓ User created: ${user.id} (${user.email})`);

  // 2. Create test run (starts in PENDING so Product Manager plans from scratch)
  console.log('\n2. Creating test run...');
  const run = await prisma.run.create({
    data: {
      userId: user.id,
      idea: testIdea,
      status: 'PENDING',
    },
  });
  console.log(`   ✓ Run created: ${run.id}`);
  console.log(`   💡 Idea: "${testIdea}"`);

  // 3. Start orchestrator
  console.log('\n3. Starting orchestrator (PM -> Architect -> Developer -> Reviewer)...');
  console.log(`   📡 SSE endpoint: http://localhost:${config.PORT}/api/runs/${run.id}/stream`);
  console.log(`   🎯 Max turns: ${config.MAX_TURNS_PER_RUN}, Max review rounds: ${config.MAX_REVIEW_ROUNDS}`);
  console.log('\n   ⏳ Running pipeline...\n');

  const startTime = Date.now();

  try {
    await startOrchestrator(run.id);
    console.log('\n   ✅ Orchestrator finished!');
  } catch (error: any) {
    console.error('\n   ❌ Orchestrator failed:', error.message);
    process.exit(1);
  }

  // 4. Verify results
  console.log('\n4. Verifying results...');
  const finalRun = await prisma.run.findUnique({
    where: { id: run.id },
    include: {
      messages: { orderBy: { turn: 'asc' } },
      toolLogs: { orderBy: { createdAt: 'asc' } },
      auditLogs: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!finalRun) {
    console.error('   ❌ Run not found after completion');
    process.exit(1);
  }

  console.log(`   📊 Final status: ${finalRun.status}`);
  console.log(`   🔄 Turns used: ${finalRun.currentTurn} / ${config.MAX_TURNS_PER_RUN}`);
  console.log(`   🔍 Review rounds: ${finalRun.reviewRounds} / ${config.MAX_REVIEW_ROUNDS}`);
  console.log(`   💬 Messages: ${finalRun.messages.length}`);
  console.log(`   🔧 Tool calls: ${finalRun.toolLogs.length}`);
  console.log(`   📝 Audit logs: ${finalRun.auditLogs.length}`);
  console.log(`   📦 Workspace: ${finalRun.workspacePath || 'N/A'}`);
  console.log(`   📁 ZIP: ${finalRun.finalZipPath || 'N/A'}`);
  console.log(`   🧾 Summary: ${finalRun.summary || 'N/A'}`);

  console.log('\n   📜 Tool Call Trace:');
  for (const log of finalRun.toolLogs) {
    let target = '';
    try {
      const parsed = JSON.parse(log.input);
      target = parsed.path || parsed.query || '';
    } catch {
      target = '';
    }
    console.log(`      - [${log.agent}] ${log.toolName}(${target}) -> ${log.success ? 'OK' : `FAIL: ${log.error}`} (${log.durationMs}ms)`);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n⏱️  Total duration: ${duration}s`);

  // Check workspace files
  if (finalRun.workspacePath) {
    const { workspaceService } = await import('../src/workspace/index.js');
    const tree = await workspaceService.getFileTree(run.id);
    if (tree) {
      const files = flattenTree(tree).filter(f => f.type === 'file');
      console.log(`\n📂 Files created (${files.length}):`);
      for (const file of files) {
        console.log(`   - ${file.path} (${file.size ? `${(file.size / 1024).toFixed(1)} KB` : '0 B'})`);
      }
    }
  }

  if (finalRun.status === 'FAILED') {
    console.error('\n❌ Run ended with FAILED status.');
    process.exit(1);
  }

  console.log('\n✨ Test completed successfully!');
  process.exit(0);
}

function flattenTree(tree: any): any[] {
  const result = [tree];
  if (tree.children) {
    for (const child of tree.children) {
      result.push(...flattenTree(child));
    }
  }
  return result;
}

main().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});