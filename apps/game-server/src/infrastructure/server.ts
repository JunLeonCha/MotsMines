import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createServer } from 'node:http';
import express from 'express';
import { GameRoom, metrics } from './game-room.js';

export function createGameServer(
  allowedOrigins = (
    process.env['PUBLIC_ORIGIN'] ??
    'http://localhost:4200,http://127.0.0.1:4200,http://localhost:8080'
  ).split(','),
  roomClass: typeof GameRoom = GameRoom,
): Server {
  const app = express();
  app.disable('x-powered-by');
  const attempts = new Map<string, { at: number; count: number }>();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'POST' && req.path.startsWith('/matchmake/')) {
      const now = performance.now();
      for (const [key, value] of attempts) if (now - value.at > 60_000) attempts.delete(key);
      const key = req.socket.remoteAddress ?? 'local';
      const entry = attempts.get(key) ?? { at: now, count: 0 };
      if (++entry.count > 60 || attempts.size > 10_000) {
        res.status(429).json({ error: 'Trop de connexions. Réessaie dans une minute.' });
        return;
      }
      attempts.set(key, entry);
    }
    next();
  });
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/metrics', (_req, res) => res.json(metrics));
  const http = createServer(app);
  const server = new Server({
    transport: new WebSocketTransport({
      server: http,
      maxPayload: 2048,
      pingInterval: 5000,
      pingMaxRetries: 2,
      beforeUpgrade: (_req, context) => {
        const origin = context.headers.get('origin');
        if (origin && !allowedOrigins.includes(origin))
          return new Response('Forbidden', { status: 403 });
        return undefined;
      },
    }),
    greet: false,
    gracefullyShutdown: false,
  });
  server.define('mots_mines', roomClass);
  return server;
}
