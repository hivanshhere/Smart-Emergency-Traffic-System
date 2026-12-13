import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const entrypoint = fileURLToPath(new URL('../../../ai-engine/main.py', import.meta.url));
const projectDir = fileURLToPath(new URL('../../../', import.meta.url));
const venvPython = join(projectDir, '.venv', ...(process.platform === 'win32'
  ? ['Scripts', 'python.exe']
  : ['bin', 'python']));

function reportFrom(stdout) {
  try {
    return JSON.parse(stdout.trim().split('\n').at(-1));
  } catch {
    return null;
  }
}

export function createVideoWorker(python = process.env.AI_PYTHON || (existsSync(venvPython) ? venvPython : 'python')) {
  async function invoke(args, timeout, fallback) {
    try {
      const { stdout } = await execute(python, ['-B', entrypoint, '--json-report', ...args], {
        cwd: projectDir,
        timeout,
        maxBuffer: 256 * 1024,
        windowsHide: true,
      });
      return reportFrom(stdout);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error('Python was not found. Set up the project environment or configure AI_PYTHON.');
      }
      if (error.killed) throw new Error('The AI worker timed out. Try a shorter video or check the Python environment.');
      throw new Error(reportFrom(error.stdout ?? '')?.error ?? fallback);
    }
  }

  return {
    async check() {
      const report = await invoke(['--check'], 30_000, 'Unable to start the AI worker. Check the Python environment.');
      if (report?.ready !== true) throw new Error('The AI worker did not report readiness.');
      return report;
    },
    async process(video, outputDir, line) {
      const trackingArgs = line ? ['--track', '--line-orientation', line.orientation, '--line-position', String(line.position)] : [];
      const report = await invoke(
        ['--input', video, '--output-dir', outputDir, '--browser-preview', ...trackingArgs],
        30 * 60_000,
        'Video processing failed. Check the video codec and AI setup.',
      );
      if (typeof report?.run !== 'string' || !/^run-[a-z0-9_]+$/.test(report.run)) return null;
      return join(outputDir, report.run);
    },
  };
}
