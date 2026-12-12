import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const services = [
  { name: 'api', args: ['run', 'dev', '-w', 'apps/api'] },
  { name: 'web', args: ['run', 'dev', '-w', 'apps/web'] },
];

const children = [];
let exiting = false;

function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) {
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
    }
  }
  process.exit(code);
}

for (const svc of services) {
  const child = spawn(npmCmd, svc.args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
  });
  children.push(child);

  child.stdout?.on('data', (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line) process.stdout.write(`[${svc.name}] ${line}\n`);
    }
  });
  child.stderr?.on('data', (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line) process.stderr.write(`[${svc.name}] ${line}\n`);
    }
  });
  child.on('exit', (code) => {
    if (!exiting && code && code !== 0) {
      process.stderr.write(`[${svc.name}] exited with code ${code}\n`);
      shutdown(code);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
