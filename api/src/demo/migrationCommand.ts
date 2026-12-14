import { spawnSync } from 'child_process';
import { assertLocalEnvironment } from './policy';

export function runLocalMigrations(env: NodeJS.ProcessEnv, run: typeof spawnSync = spawnSync) {
  assertLocalEnvironment(env);
  return run(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { env, stdio: 'inherit' });
}
