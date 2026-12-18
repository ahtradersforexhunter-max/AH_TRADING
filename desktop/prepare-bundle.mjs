import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(__dirname, 'server-bundle');
const require = createRequire(import.meta.url);

// Guard against accidentally copying environment secrets into desktop packaging artifacts
for (const forbidden of ['.env', '.env.local', '.env.production']) {
  const candidate = path.join(__dirname, forbidden);
  if (fs.existsSync(candidate)) {
    throw new Error(`Refusing to package desktop bundle: remove secret file ${candidate}`);
  }
}

fs.mkdirSync(outDir, { recursive: true });

let build;
try {
  const esbuildMod = require('esbuild');
  build = esbuildMod.build;
} catch {
  const esbuildPath = path.join(rootDir, 'node_modules', 'esbuild', 'lib', 'main.js');
  const esbuildMod = await import(pathToFileURL(esbuildPath).href);
  build = esbuildMod.build || esbuildMod.default?.build;
}

if (typeof build !== 'function') {
  throw new Error('Failed to resolve esbuild build function on Windows / Node.js runtime.');
}

const outfile = path.join(outDir, 'server.mjs');
await build({
  entryPoints: [path.join(rootDir, 'server.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile,
  banner: {
    js: "import { createRequire as __ahCreateRequire } from 'node:module'; const require = __ahCreateRequire(import.meta.url);",
  },
  external: ['vite', '@vitejs/plugin-react', 'tsx', 'esbuild', 'typescript', 'electron'],
  logLevel: 'info',
});

// Verify no literal API key pattern was injected into bundle
const bundledText = fs.readFileSync(outfile, 'utf8');
if (/AIza[0-9A-Za-z_-]{20,}/.test(bundledText)) {
  throw new Error('Secret leak check failed: Google API key pattern detected in desktop bundle.');
}

console.log('[AH TRADING Desktop] Bundled server.ts -> desktop/server-bundle/server.mjs (zero secrets verified)');
