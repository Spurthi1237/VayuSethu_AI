import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { app } from './app.js';
import { getGeminiApiKey } from './gemini.js';

const PORT = parseInt(process.env.PORT || '3001', 10);

// In production, serve the built Vite static frontend from dist/
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = app.listen(PORT, () => {
  const hasGemini = Boolean(getGeminiApiKey());
  console.log(`\n======================================================`);
  console.log(`🌿 Vayu Sethu Intelligence Server Running`);
  console.log(`📡 URL: http://localhost:${PORT}`);
  console.log(`🗄️  Database: SQLite (node:sqlite) at data/vayusethu.db`);
  console.log(`🤖 Gemini AI: ${hasGemini ? 'Configured (Active)' : 'Not Set (Set GEMINI_API_KEY in .env)'}`);
  console.log(`======================================================\n`);
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
