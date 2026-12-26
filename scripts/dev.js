import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function run(name, args, color) {
  const proc = spawn(npmCmd, args, {
    cwd: rootDir,
    stdio: 'pipe',
    shell: isWin,
  });

  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  proc.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim()) process.stdout.write(prefix + line + '\n');
    }
  });
  proc.stderr.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim()) process.stderr.write(prefix + line + '\n');
    }
  });
  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`${prefix}exited with code ${code}`);
    }
  });
  return proc;
}

const server = run('server', ['--prefix', 'server', 'run', 'dev'], '36');
const client = run('client', ['--prefix', 'client', 'run', 'dev'], '35');

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
