import { spawn } from 'node:child_process';
import path from 'node:path';

function startProcess(name, scriptArgs) {
  const child = spawn(process.execPath, scriptArgs, {
    stdio: 'inherit',
    shell: false,
    cwd: process.cwd(),
  });

  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });

  return child;
}

console.log('Starting Vayu Sethu Backend API (port 3001) + Vite Frontend...');

const serverProc = startProcess('Backend', ['server/index.js']);
const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
const viteProc = startProcess('Frontend', [viteBin]);

function shutdown() {
  try {
    serverProc.kill();
    viteProc.kill();
  } catch {}
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
