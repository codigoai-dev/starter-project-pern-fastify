// npm run dev: builds the wiring, keeps it current while core/ and features/ change, and runs the server.
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { register } from './registry.mjs';

const refresh = () => register().catch(e => console.error(e.message));
await refresh();
let timer;
for (const dir of ['core', 'features']) {
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 300);
  });
}
spawn(process.execPath, ['app/backend/server.ts', '--dev'], { stdio: 'inherit' }).on('exit', code => process.exit(code ?? 0));
