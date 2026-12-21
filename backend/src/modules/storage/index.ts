import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';

export interface FilesystemStats {
  totalBytes: number;
  freeBytes: number;
  availableBytes: number;
  usedPercent: number;
}

export async function getFilesystemStats(targetPath: string): Promise<FilesystemStats | null> {
  try {
    const stats = await fsp.statfs(targetPath);
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    const freeBytes = Number(stats.bfree) * Number(stats.bsize);
    const availableBytes = Number(stats.bavail) * Number(stats.bsize);
    const usedPercent =
      totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 1000) / 10 : 0;
    return { totalBytes, freeBytes, availableBytes, usedPercent };
  } catch {
    return null;
  }
}

export interface StorageProvider {
  put(relativePath: string, data: Buffer | Uint8Array): Promise<void>;
  getReadStream(relativePath: string): Promise<Readable>;
  delete(relativePath: string): Promise<void>;
  exists(relativePath: string): Promise<boolean>;
  getUsageStats(): Promise<{ totalBytes: number; fileCount: number }>;
}

/**
 * Local disk storage implementation with strict path-traversal containment.
 * Can be swapped for Cloudflare R2 or S3 without changing email processing logic.
 */
export class LocalDiskStorageProvider implements StorageProvider {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
    fs.mkdirSync(this.rootDir, { recursive: true, mode: 0o750 });
  }

  private resolveSafePath(relativePath: string): string {
    if (!relativePath || path.isAbsolute(relativePath)) {
      throw new Error('Invalid relative storage path');
    }
    const resolved = path.resolve(this.rootDir, relativePath);
    const rootWithSep = this.rootDir.endsWith(path.sep) ? this.rootDir : `${this.rootDir}${path.sep}`;
    if (!resolved.startsWith(rootWithSep)) {
      throw new Error('Path traversal attempt detected');
    }
    return resolved;
  }

  async put(relativePath: string, data: Buffer | Uint8Array): Promise<void> {
    const fullPath = this.resolveSafePath(relativePath);
    await fsp.mkdir(path.dirname(fullPath), { recursive: true, mode: 0o750 });
    await fsp.writeFile(fullPath, data, { mode: 0o640 });
  }

  async getReadStream(relativePath: string): Promise<Readable> {
    const fullPath = this.resolveSafePath(relativePath);
    await fsp.access(fullPath, fs.constants.R_OK);
    return fs.createReadStream(fullPath);
  }

  async delete(relativePath: string): Promise<void> {
    const fullPath = this.resolveSafePath(relativePath);
    await fsp.rm(fullPath, { force: true });
  }

  async exists(relativePath: string): Promise<boolean> {
    try {
      const fullPath = this.resolveSafePath(relativePath);
      await fsp.access(fullPath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  async getUsageStats(): Promise<{ totalBytes: number; fileCount: number }> {
    let totalBytes = 0;
    let fileCount = 0;

    async function walk(dir: string): Promise<void> {
      let entries: fs.Dirent[];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          const stat = await fsp.stat(full);
          totalBytes += stat.size;
          fileCount += 1;
        }
      }
    }

    await walk(this.rootDir);
    return { totalBytes, fileCount };
  }
}
