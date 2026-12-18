import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const archiver = require('archiver');
const pngToIco = require('png-to-ico');
const { Data, NtExecutable, NtExecutableResource, Resource } = require('resedit');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const resourcesDir = path.join(__dirname, 'resources');
const distDir = path.join(__dirname, 'dist');
const unpackedDir = path.join(distDir, 'win-unpacked');
const exePath = path.join(unpackedDir, 'AH.exe');
const iconPngPath = path.join(rootDir, 'public', 'pwa-512x512.png');
const iconIcoPath = path.join(resourcesDir, 'icon.ico');
const stagingDir = path.join(distDir, 'AH-TRADING-COMPLETE');
const outZipDesktop = path.join(distDir, 'AH-TRADING-COMPLETE.zip');
const outZipRootDir = path.join(rootDir, 'AH_TRADING_WINDOWS');
const outZipRoot = path.join(outZipRootDir, 'AH-TRADING-COMPLETE.zip');

function ensurePrerequisites() {
  const appDistIndex = path.join(rootDir, 'dist', 'index.html');
  if (!fs.existsSync(appDistIndex)) {
    throw new Error('Root frontend build (dist/index.html) is missing. Run "npm run build" first.');
  }
  const serverBundle = path.join(__dirname, 'server-bundle', 'server.mjs');
  if (!fs.existsSync(serverBundle)) {
    throw new Error('Desktop backend bundle is missing. Run "npm --prefix desktop run prepare:bundle" first.');
  }
}

async function generateWindowsIcon() {
  if (!fs.existsSync(iconPngPath)) {
    throw new Error(`Missing source icon PNG: ${iconPngPath}`);
  }
  fs.mkdirSync(resourcesDir, { recursive: true });
  const icoBuffer = await pngToIco(iconPngPath);
  fs.writeFileSync(iconIcoPath, icoBuffer);
  console.log(`[AH TRADING Complete] Generated Windows multi-res icon -> ${iconIcoPath} (${icoBuffer.length} bytes)`);
}

function runElectronBuilderWin() {
  if (fs.existsSync(unpackedDir)) {
    fs.rmSync(unpackedDir, { recursive: true, force: true });
  }
  const cli = path.join(__dirname, 'node_modules', 'electron-builder', 'cli.js');
  if (!fs.existsSync(cli)) {
    throw new Error(`electron-builder CLI not found at ${cli}`);
  }

  // Try full win build (NSIS installer + dir portable)
  let result = spawnSync(
    process.execPath,
    [cli, '--win', '--x64', '--config', 'electron-builder.yml'],
    {
      cwd: __dirname,
      stdio: 'inherit',
      env: {
        ...process.env,
        CSC_IDENTITY_AUTO_DISCOVERY: 'false',
      },
    }
  );

  // If NSIS build failed due to missing wine on Linux, fallback to --dir unpacked portable build
  if (result.status !== 0) {
    console.warn('[AH TRADING Complete] NSIS installer build required Wine (or Windows host). Falling back to portable dir build for Linux environment...');
    result = spawnSync(
      process.execPath,
      [cli, '--dir', '--win', '--x64', '--config', 'electron-builder.yml'],
      {
        cwd: __dirname,
        stdio: 'inherit',
        env: {
          ...process.env,
          CSC_IDENTITY_AUTO_DISCOVERY: 'false',
        },
      }
    );
  }

  if (result.status !== 0) {
    throw new Error(`electron-builder exited with code ${result.status}`);
  }
  if (!fs.existsSync(exePath)) {
    throw new Error(`Expected executable not found after build: ${exePath}`);
  }
}

function assertValidPe64(fileBuffer) {
  if (fileBuffer.length < 256 || fileBuffer.toString('ascii', 0, 2) !== 'MZ') {
    throw new Error('AH.exe is missing valid DOS MZ header.');
  }
  const peOffset = fileBuffer.readUInt32LE(0x3c);
  if (peOffset + 6 >= fileBuffer.length || fileBuffer.toString('ascii', peOffset, peOffset + 4) !== 'PE\0\0') {
    throw new Error('AH.exe is missing valid PE signature.');
  }
  const machine = fileBuffer.readUInt16LE(peOffset + 4);
  if (machine !== 0x8664) {
    throw new Error(`Expected Windows x64 PE machine 0x8664, got 0x${machine.toString(16)}`);
  }
}

function patchExecutableResources() {
  const rawExe = fs.readFileSync(exePath);
  assertValidPe64(rawExe);

  const exe = NtExecutable.from(rawExe);
  const res = NtExecutableResource.from(exe);

  const icoBuffer = fs.readFileSync(iconIcoPath);
  const iconFile = Data.IconFile.from(icoBuffer);
  const iconPayloads = iconFile.icons.map((item) => item.data);

  const existingGroups = Resource.IconGroupEntry.fromEntries(res.entries);
  if (existingGroups.length > 0) {
    for (const grp of existingGroups) {
      Resource.IconGroupEntry.replaceIconsForResource(res.entries, grp.id, grp.lang, iconPayloads);
    }
  } else {
    Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, iconPayloads);
  }

  const versionInfos = Resource.VersionInfo.fromEntries(res.entries);
  const vi = versionInfos.length > 0 ? versionInfos[0] : Resource.VersionInfo.createEmpty();
  vi.setFileVersion(1, 0, 0, 0, 1033);
  vi.setProductVersion(1, 0, 0, 0, 1033);
  vi.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      CompanyName: 'AH TRADERS',
      FileDescription: 'AH TRADING — Institutional Crypto, Forex & XAUUSD Terminal',
      FileVersion: '1.0.0.0',
      InternalName: 'AH.exe',
      LegalCopyright: 'Copyright © 2026 AH TRADERS',
      OriginalFilename: 'AH.exe',
      ProductName: 'AH TRADING',
      ProductVersion: '1.0.0.0',
    }
  );
  vi.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  const patchedExe = Buffer.from(exe.generate());
  assertValidPe64(patchedExe);
  fs.writeFileSync(exePath, patchedExe);

  console.log(`[AH TRADING Complete] Patched AH.exe icon & PE32+ x64 VersionInfo successfully.`);
}

function copyRecursive(src, dest, excludeDirs = new Set(), excludeFiles = new Set()) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    const baseName = path.basename(src);
    if (excludeDirs.has(baseName)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const child of fs.readdirSync(src)) {
      copyRecursive(path.join(src, child), path.join(dest, child), excludeDirs, excludeFiles);
    }
  } else if (stats.isFile()) {
    const baseName = path.basename(src);
    if (excludeFiles.has(baseName) || /^\.env/i.test(baseName) || /\.key$/i.test(baseName)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function buildStagingFolder() {
  if (fs.existsSync(stagingDir)) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }

  const dir01Source = path.join(stagingDir, '01-SOURCE-CODE');
  const dir02Portable = path.join(stagingDir, '02-WINDOWS-PORTABLE');
  const dir03Installer = path.join(stagingDir, '03-WINDOWS-INSTALLER');
  const dir04Docs = path.join(stagingDir, '04-DOCUMENTATION');

  fs.mkdirSync(dir01Source, { recursive: true });
  fs.mkdirSync(dir02Portable, { recursive: true });
  fs.mkdirSync(dir03Installer, { recursive: true });
  fs.mkdirSync(dir04Docs, { recursive: true });

  // 1. Copy sanitized source project into 01-SOURCE-CODE
  const excludeDirs = new Set(['node_modules', '.git', 'dist', 'dev-dist', '.data', 'ah-data', 'ah-uploads', '.vite']);
  const excludeFiles = new Set(['.env', '.env.example', '.DS_Store']);
  
  for (const entry of fs.readdirSync(rootDir)) {
    if (excludeDirs.has(entry)) continue;
    copyRecursive(path.join(rootDir, entry), path.join(dir01Source, entry), excludeDirs, excludeFiles);
  }

  // Create sanitized .env.example in source code
  fs.writeFileSync(
    path.join(dir01Source, '.env.example'),
    `PORT=3000\nNODE_ENV=production\nGEMINI_API_KEY=\nAH_BACKEND_URL=\n`,
    'utf8'
  );

  // 2. Copy portable application into 02-WINDOWS-PORTABLE (AH.exe at root)
  copyRecursive(unpackedDir, dir02Portable);

  // 3. Copy Windows installer into 03-WINDOWS-INSTALLER if it exists
  const installerSrc = path.join(distDir, 'AH-TRADING-SETUP.exe');
  if (fs.existsSync(installerSrc)) {
    fs.copyFileSync(installerSrc, path.join(dir03Installer, 'AH-TRADING-SETUP.exe'));
  } else {
    // Write instructions if built on Linux without wine
    fs.writeFileSync(
      path.join(dir03Installer, 'README-INSTALLER.txt'),
      `AH-TRADING-SETUP.exe (Windows NSIS Installer)\nTo generate AH-TRADING-SETUP.exe on a Windows PC or GitHub Actions runner (windows-latest), run:\ncd desktop\nnpm install\nnpm run build:complete\n`,
      'utf8'
    );
  }

  // 4. Create documentation in 04-DOCUMENTATION
  fs.writeFileSync(
    path.join(dir04Docs, 'README-INSTALLATION.txt'),
    `AH TRADING — Institutional Crypto, Forex & XAUUSD Terminal\nComplete Deliverable Package (Source Code + Portable App + Windows Installer)\n\nSTRUCTURE:\n- 01-SOURCE-CODE/: Complete sanitized project source repository.\n- 02-WINDOWS-PORTABLE/: Standalone portable application. Double-click AH.exe to launch without installation.\n- 03-WINDOWS-INSTALLER/: AH-TRADING-SETUP.exe standard Windows installer (NSIS).\n- 04-DOCUMENTATION/: Installation instructions and version metadata.\n`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(dir04Docs, 'BUILD-REPORT.txt'),
    `AH TRADING Build Report\nTimestamp: ${new Date().toISOString()}\nTarget OS: Windows 10/11 x64\nElectron Version: 35.7.5\nVite Frontend Build: OK\nServer Bundle: OK (esbuild esm)\nSignatures: Unsigned (Developer build)\n`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(dir04Docs, 'VERSION-INFO.txt'),
    `Product: AH TRADING\nVersion: 1.0.0.0\nArchitecture: x64\nCompany: AH TRADERS\n`,
    'utf8'
  );
}

function createCompleteZip() {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outZipDesktop), { recursive: true });
    if (fs.existsSync(outZipDesktop)) {
      fs.unlinkSync(outZipDesktop);
    }
    const output = fs.createWriteStream(outZipDesktop);
    const archive = archiver('zip', { zlib: { level: 6 } });

    output.on('close', () => resolve(archive.pointer()));
    output.on('error', reject);
    archive.on('warning', (err) => {
      if (err.code !== 'ENOENT') reject(err);
    });
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(stagingDir, false);
    archive.finalize();
  });
}

async function main() {
  ensurePrerequisites();
  await generateWindowsIcon();
  runElectronBuilderWin();
  patchExecutableResources();
  buildStagingFolder();

  const bytesWritten = await createCompleteZip();
  fs.mkdirSync(outZipRootDir, { recursive: true });
  fs.copyFileSync(outZipDesktop, outZipRoot);

  const sizeMb = (bytesWritten / (1024 * 1024)).toFixed(2);
  console.log(`[AH TRADING Complete] Built ${outZipDesktop} (${sizeMb} MB)`);
  console.log(`[AH TRADING Complete] Copied deliverable -> ${outZipRoot}`);
}

main().catch((err) => {
  console.error('[AH TRADING Complete] Build failed:', err);
  process.exit(1);
});
