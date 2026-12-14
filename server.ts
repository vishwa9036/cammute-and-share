import http from 'http';
import path from 'path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { connectDatabase } from './server/db.ts';
import { registerApiRoutes } from './server/routes.ts';
import { initSocketServer } from './server/socket.ts';

dotenv.config();

async function startServer() {
  await connectDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use('/api/driver', express.json({ limit: '12mb' }));
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  registerApiRoutes(app);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[CommuteShare] Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
