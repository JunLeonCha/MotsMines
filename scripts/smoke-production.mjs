import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@colyseus/sdk';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
let child;
async function start() {
  child = spawn(process.execPath, ['dist/server/apps/game-server/src/main.js'], {
    cwd: root,
    env: { ...process.env, PORT: '2569' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (chunk) => {
    logs += chunk;
  });
  child.stderr.on('data', (chunk) => {
    logs += chunk;
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('Production server exited: ' + logs);
    try {
      const response = await fetch('http://127.0.0.1:2569/health');
      if (response.ok) return;
    } catch {}
    await delay(100);
  }
  throw new Error('Production server did not start: ' + logs);
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  const closed = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  await closed;
  child = null;
}
try {
  await start();
  const client = new Client('http://127.0.0.1:2569');
  const room = await client.create('mots_mines', { nickname: 'Production', avatar: 0 });
  room.onMessage('game:state', () => {});
  room.onError(() => {});
  room.reconnection.enabled = false;
  const code = room.roomId;
  assert.match(code, /^[A-Z2-9]{6}$/);
  await stop();
  await start();
  await assert.rejects(() => client.joinById(code, { nickname: 'Retour', avatar: 1 }));
  const fresh = await client.create('mots_mines', { nickname: 'Nouvelle partie', avatar: 2 });
  fresh.onMessage('game:state', () => {});
  await fresh.leave();
  console.log(
    'Production vérifiée : JavaScript compilé, lexique embarqué, HTTP, WebSocket, salons effacés au redémarrage et nouvelle création possible.',
  );
} finally {
  await stop();
}
