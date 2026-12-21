import { env } from '../../config/env.js';
import { sqlite } from '../../database/index.js';
import { LocalDiskStorageProvider } from '../storage/index.js';
import { runCleanup } from './service.js';

async function main() {
  const storage = new LocalDiskStorageProvider(env.BLINKMAIL_STORAGE_PATH);
  const result = await runCleanup(storage);
  console.log(JSON.stringify({ event: 'cleanup_complete', ...result }));
  sqlite.close();
  if (result.errors > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Cleanup CLI failed:', err instanceof Error ? err.message : 'Unknown error');
  sqlite.close();
  process.exit(1);
});
