import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const MIME_TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.ged': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

function collectWorkspaceFiles(rootDir: string): string[] {
  const results: string[] = [];
  const rootFiles = ['project.json', 'geocache.json', 'tree.ged'];
  for (const name of rootFiles) {
    if (fs.existsSync(path.join(rootDir, name))) {
      results.push(name);
    }
  }

  const walk = (relDir: string, allowedExts?: Set<string>) => {
    const abs = path.join(rootDir, relDir);
    if (!fs.existsSync(abs)) return;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const childRel = path.posix.join(relDir, entry.name);
      if (entry.isDirectory()) {
        walk(childRel, allowedExts);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!allowedExts || allowedExts.has(ext)) {
          results.push(childRel);
        }
      }
    }
  };

  walk('data', new Set(['.json', '.jsonl']));
  walk('sources', new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.pdf']));
  return results.sort();
}

function localWorkspacePlugin(): Plugin {
  const workspaceEnv = process.env.GENKIT_WORKSPACE;
  const resolvedRoot = workspaceEnv ? path.resolve(workspaceEnv) : null;

  return {
    name: 'genealogy-atlas-local-workspace',
    configureServer(server) {
      server.middlewares.use('/__workspace/', (req, res, next) => {
        if (!resolvedRoot || !fs.existsSync(resolvedRoot)) {
          if (req.url === '/manifest.json') {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ available: false, files: [] }));
            return;
          }
          res.statusCode = 404;
          res.end('No local workspace configured.');
          return;
        }

        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        if (urlPath === '/manifest.json') {
          const files = collectWorkspaceFiles(resolvedRoot);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              available: true,
              name: path.basename(resolvedRoot),
              files,
            }),
          );
          return;
        }

        if (urlPath.startsWith('/files/')) {
          const relPath = urlPath.slice('/files/'.length);
          const candidate = path.resolve(resolvedRoot, relPath);
          const rootWithSep = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
          if (!candidate.startsWith(rootWithSep) || !fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
            res.statusCode = 404;
            res.end('Not found');
            return;
          }
          const ext = path.extname(candidate).toLowerCase();
          res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-cache');
          fs.createReadStream(candidate).pipe(res);
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), localWorkspacePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5179,
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
