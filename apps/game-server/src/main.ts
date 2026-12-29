import { createGameServer } from './infrastructure/server.js';
const port = Number(process.env['PORT'] ?? 2567);
const server = createGameServer();
await server.listen(port, '0.0.0.0');
console.log(`MOTS MINÉS — serveur prêt sur http://localhost:${port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void server.gracefullyShutdown(false).then(() => process.exit(0));
  });
