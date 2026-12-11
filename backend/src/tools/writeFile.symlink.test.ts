import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as path from 'path';

const writeFileSpy = vi.fn().mockResolvedValue(undefined);
const mkdirSpy = vi.fn().mockResolvedValue(undefined);
const statSpy = vi.fn().mockResolvedValue({ size: 10 });
const lstatSpy = vi.fn();
const realpathSpy = vi.fn();

vi.mock('fs/promises', () => ({
  mkdir: mkdirSpy,
  writeFile: writeFileSpy,
  stat: statSpy,
  lstat: lstatSpy,
  realpath: realpathSpy,
  readFile: vi.fn(),
  readdir: vi.fn(),
  rm: vi.fn(),
}));

describe('write_file symlink blocking', () => {
  const workspaceBase = path.resolve('/virtual-workspaces');
  const runId = 'symlink-run';
  const runRoot = path.resolve(workspaceBase, runId);

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL = 'file:./dev.db';
    process.env.JWT_SECRET = 'test-jwt-secret-key-that-is-at-least-32-chars';
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    process.env.WORKSPACE_BASE_PATH = workspaceBase;
    process.env.MOCK_AGENTS = 'false';
  });

  it('blocks writing inside a symlinked directory', async () => {
    const { executeWriteFile } = await import('./writeFile.js');

    realpathSpy.mockImplementation(async (p: string) => path.resolve(p));
    lstatSpy.mockImplementation(async (p: string) => {
      if (path.resolve(p) === path.join(runRoot, 'escape-dir')) {
        return { isSymbolicLink: () => true, isDirectory: () => false };
      }
      const err: any = new Error('ENOENT');
      err.code = 'ENOENT';
      throw err;
    });

    await expect(
      executeWriteFile(runId, { path: 'escape-dir/pwn.txt', content: 'pwn' })
    ).rejects.toThrow(/symbolic links are not allowed/i);

    expect(writeFileSpy).not.toHaveBeenCalled();
  });

  it('blocks overwriting an existing symlinked target file', async () => {
    const { executeWriteFile } = await import('./writeFile.js');

    realpathSpy.mockImplementation(async (p: string) => path.resolve(p));
    lstatSpy.mockImplementation(async (p: string) => {
      if (path.resolve(p) === path.join(runRoot, 'escape.txt')) {
        return { isSymbolicLink: () => true, isDirectory: () => false };
      }
      const err: any = new Error('ENOENT');
      err.code = 'ENOENT';
      throw err;
    });

    await expect(
      executeWriteFile(runId, { path: 'escape.txt', content: 'pwn' })
    ).rejects.toThrow(/symbolic links are not allowed/i);

    expect(writeFileSpy).not.toHaveBeenCalled();
  });

  it('blocks when resolved realpath escapes workspace root', async () => {
    const { executeWriteFile } = await import('./writeFile.js');

    lstatSpy.mockImplementation(async (p: string) => {
      if (path.resolve(p) === path.join(runRoot, 'subdir')) {
        return { isSymbolicLink: () => false, isDirectory: () => true };
      }
      const err: any = new Error('ENOENT');
      err.code = 'ENOENT';
      throw err;
    });

    realpathSpy.mockImplementation(async (p: string) => {
      const resolved = path.resolve(p);
      if (resolved === runRoot) return runRoot;
      return path.resolve('/outside-secret-dir');
    });

    await expect(
      executeWriteFile(runId, { path: 'subdir/pwn.txt', content: 'pwn' })
    ).rejects.toThrow(/symlink escape detected/i);

    expect(writeFileSpy).not.toHaveBeenCalled();
  });
});
