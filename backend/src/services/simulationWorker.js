import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../../', import.meta.url));
const entry = join(project, 'simulation', 'scripts', 'run_live_simulation.py');
const venv = join(project, '.venv', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
const maxLine = 256 * 1024;

export function readMessages(stream, receive) {
  let fragment = '';
  let dropping = false;
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const lines = chunk.split('\n');
    const last = lines.pop();
    for (const line of lines) {
      if (!dropping && fragment.length + line.length <= maxLine) {
        let message;
        try { message = JSON.parse(fragment + line); } catch { /* Ignore invalid worker lines. */ }
        if (message && typeof message === 'object') receive(message);
      }
      fragment = '';
      dropping = false;
    }
    if (dropping || fragment.length + last.length > maxLine) {
      fragment = '';
      dropping = true;
    } else {
      fragment += last;
    }
  });
}

export function createSimulationWorker(python = process.env.SIMULATION_PYTHON || (existsSync(venv) ? venv : 'python')) {
  function launch(args, gui = false) {
    const child = spawn(python, ['-B', '-u', entry, ...args], {
      cwd: project, shell: false, windowsHide: !gui, stdio: ['pipe', 'pipe', 'pipe'],
    });
    let diagnostics = '';
    child.stderr.setEncoding('utf8').on('data', (chunk) => { diagnostics = (diagnostics + chunk).slice(-8000); });
    child.once('close', (code) => {
      if (code !== 0 && diagnostics.trim()) console.warn(`SUMO worker exited (${code}).\n${diagnostics.trim()}`);
    });
    child.stdin.on('error', () => {});
    return child;
  }

  return {
    check() {
      return new Promise((resolve) => {
        const unavailable = { sumo: false, gui: false, controller: false, ready: false };
        const child = launch(['--check']);
        let report;
        const timer = setTimeout(() => { child.kill(); resolve(unavailable); }, 8_000);
        readMessages(child.stdout, ({ type, data }) => { if (type === 'health') report = data; });
        child.once('error', () => { clearTimeout(timer); resolve(unavailable); });
        child.once('close', (code) => { clearTimeout(timer); resolve(code === 0 && report ? report : unavailable); });
      });
    },
    start({ jobId, mode, seed, gui }) {
      return launch(['--job-id', jobId, '--mode', mode, '--seed', String(seed), ...(gui ? ['--gui'] : [])], gui);
    },
    terminate(child) {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
      if (process.platform !== 'win32') { child.kill(); return; }
      const taskkill = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
      const cleanup = spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      cleanup.once('error', () => console.warn('Could not terminate the unresponsive SUMO process tree.'));
    },
  };
}
