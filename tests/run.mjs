import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
const port = 4174;
let activeChild;
let interrupted = false;
let server;

function interrupt() {
  interrupted = true;
  activeChild?.kill('SIGTERM');
}
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);

function runScript(script) {
  return new Promise((resolve, reject) => {
    activeChild = spawn(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], {
      cwd: projectRoot,
      env: { ...process.env, TEST_BASE_URL: `http://${host}:${port}` },
      stdio: 'inherit',
    });
    activeChild.once('error', reject);
    activeChild.once('exit', code => {
      activeChild = undefined;
      resolve(code ?? 1);
    });
  });
}

try {
  // strictPort prevents tests from silently running against somebody else's app.
  server = await createServer({
    root: projectRoot,
    cacheDir: 'node_modules/.vite-tests',
    logLevel: 'warn',
    server: { host, port, strictPort: true, open: false, hmr: false },
  });
  await server.listen();
  console.log(`Test server: http://${host}:${port}`);
  for (const script of ['world-resources.mjs', 'campaign.mjs', 'motion.mjs', 'rider-motion.mjs', 'controls.mjs', 'journey.mjs', 'transitions.mjs', 'motion-playback.mjs']) {
    if (interrupted) break;
    const code = await runScript(script);
    if (code !== 0) {
      process.exitCode = code;
      break;
    }
  }
} catch (error) {
  console.error(`Tests could not finish: ${error.message}`);
  if (error.code === 'EADDRINUSE' || /already in use/.test(error.message)) {
    console.error(`Port ${port} must be free. Stop its listener and retry npm test.`);
  }
  process.exitCode = 1;
} finally {
  activeChild?.kill('SIGTERM');
  await server?.close();
  process.removeListener('SIGINT', interrupt);
  process.removeListener('SIGTERM', interrupt);
  if (interrupted) process.exitCode = 130;
}
