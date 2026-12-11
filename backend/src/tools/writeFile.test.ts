import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

let tempRoot = '';
let workspaceBase = '';
let outsideDir = '';
let executeWriteFile: typeof import('./writeFile.js').executeWriteFile;

describe('write_file path traversal security (real filesystem)', () => {
  const runId = 'test-security-run';

  beforeAll(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'teamforge-writefile-test-'));
    workspaceBase = path.join(tempRoot, 'workspaces');
    outsideDir = path.join(tempRoot, 'outside');
    await fs.mkdir(workspaceBase, { recursive: true });
    await fs.mkdir(outsideDir, { recursive: true });

    process.env.DATABASE_URL = 'file:./dev.db';
    process.env.JWT_SECRET = 'test-jwt-secret-key-that-is-at-least-32-chars';
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    process.env.WORKSPACE_BASE_PATH = workspaceBase;
    process.env.MOCK_AGENTS = 'false';

    ({ executeWriteFile } = await import('./writeFile.js'));
  });

  afterAll(async () => {
    if (tempRoot) {
      await fs.rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('allows valid relative paths inside the workspace', async () => {
    const res = await executeWriteFile(runId, {
      path: 'src/app.ts',
      content: 'export const ok = true;\n',
    });

    expect(res.success).toBe(true);
    const written = await fs.readFile(path.join(workspaceBase, runId, 'src/app.ts'), 'utf-8');
    expect(written).toBe('export const ok = true;\n');
  });

  it('blocks ../ path traversal attempts', async () => {
    await expect(
      executeWriteFile(runId, { path: '../escaped.txt', content: 'pwn' })
    ).rejects.toThrow(/traversal/i);

    await expect(
      executeWriteFile(runId, { path: 'src/../../escaped.txt', content: 'pwn' })
    ).rejects.toThrow(/traversal/i);

    await expect(
      executeWriteFile(runId, { path: '..', content: 'pwn' })
    ).rejects.toThrow(/traversal/i);

    const escapedExists = await fs
      .access(path.join(workspaceBase, 'escaped.txt'))
      .then(() => true)
      .catch(() => false);
    expect(escapedExists).toBe(false);
  });

  it('blocks absolute paths (POSIX, Windows drive, and UNC)', async () => {
    const outsideTarget = path.join(outsideDir, 'abs-evil.txt');

    await expect(
      executeWriteFile(runId, { path: '/etc/passwd', content: 'pwn' })
    ).rejects.toThrow(/absolute/i);

    await expect(
      executeWriteFile(runId, { path: outsideTarget, content: 'pwn' })
    ).rejects.toThrow(/absolute/i);

    await expect(
      executeWriteFile(runId, { path: 'C:\\Windows\\Temp\\evil.txt', content: 'pwn' })
    ).rejects.toThrow(/absolute/i);

    await expect(
      executeWriteFile(runId, { path: '\\\\server\\share\\evil.txt', content: 'pwn' })
    ).rejects.toThrow(/absolute/i);

    const outsideExists = await fs
      .access(outsideTarget)
      .then(() => true)
      .catch(() => false);
    expect(outsideExists).toBe(false);
  });

  it('blocks OS directory and file symlinks pointing outside the workspace when OS allows symlink creation', async () => {
    const runWorkspace = path.join(workspaceBase, runId);
    await fs.mkdir(runWorkspace, { recursive: true });

    const dirLinkPath = path.join(runWorkspace, 'linked-outside-dir');
    try {
      await fs.symlink(outsideDir, dirLinkPath, process.platform === 'win32' ? 'junction' : 'dir');
      await expect(
        executeWriteFile(runId, { path: 'linked-outside-dir/pwn.txt', content: 'pwn' })
      ).rejects.toThrow(/symbolic link|symlink/i);
    } catch (err: any) {
      if (err.code !== 'EPERM') throw err;
    }

    const outsideFile = path.join(outsideDir, 'target.txt');
    await fs.writeFile(outsideFile, 'original', 'utf-8');
    const fileLinkPath = path.join(runWorkspace, 'linked-file.txt');
    try {
      await fs.symlink(outsideFile, fileLinkPath, 'file');
      await expect(
        executeWriteFile(runId, { path: 'linked-file.txt', content: 'overwritten' })
      ).rejects.toThrow(/symbolic link|symlink/i);
    } catch (err: any) {
      if (err.code !== 'EPERM') throw err;
    }
  });
});
