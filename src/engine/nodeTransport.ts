// Node transport (tests + simulation only — never imported by the web app).
// Runs the same npm package's Stockfish 19 lite single-threaded build in a child process
// (the package's documented `findEngine` + spawn approach). Killing the process is a true terminate.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import type { EngineTransport } from './EngineService';

export function nodeTransport(): EngineTransport {
  const require = createRequire(import.meta.url);
  const { findEngine } = require('stockfish') as { findEngine: (flavor: string) => string };
  const child = spawn(process.execPath, [findEngine('lite-single')], { stdio: ['pipe', 'pipe', 'ignore'] });
  let cb: (line: string) => void = () => {};
  let buf = '';
  let alive = true;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    buf += chunk;
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      if (alive && line) cb(line);
    }
  });
  child.stdin.on('error', () => {});
  child.on('exit', () => (alive = false));
  return {
    send: (cmd) => {
      if (alive) child.stdin.write(cmd + '\n');
    },
    onLine: (f) => (cb = f),
    terminate: () => {
      alive = false;
      child.kill('SIGKILL');
    },
  };
}
