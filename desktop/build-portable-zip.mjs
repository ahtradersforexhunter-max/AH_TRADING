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
const outZipDesktop = path.join(distDir, 'AH-TRADING.zip');
const outZipRootDir = path.join(rootDir, 'AH_TRADING_WINDOWS');
const outZipRoot = path.join(outZipRootDir, 'AH-TRADING.zip');

function ensureAppDistExists() {
  const appDistIndex = path.join(rootDir, 'dist', 'index.html');
  if (!fs.existsSync(appDistIndex)) {
    throw new Error('Root frontend build (dist/index.html) is missing. Run "npm run build" in workspace root first.');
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
  console.log(`[AH TRADING Portable] Generated Windows multi-res icon -> ${iconIcoPath} (${icoBuffer.length} bytes)`);
}

function runElectronBuilderDir() {
  if (fs.existsSync(unpackedDir)) {
    fs.rmSync(unpackedDir, { recursive: true, force: true });
  }
  const cli = path.join(__dirname, 'node_modules', 'electron-builder', 'cli.js');
  if (!fs.existsSync(cli)) {
    throw new Error(`electron-builder CLI not found at ${cli}`);
  }
  const result = spawnSync(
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

  console.log(
    `[AH TRADING Portable] Patched AH.exe icon (${iconPayloads.length} resolutions) & PE32+ x64 VersionInfo (${(patchedExe.length / (1024 * 1024)).toFixed(2)} MB)`
  );
}

function getPublicFirebaseWebApiKey() {
  try {
    const cfgPath = path.join(rootDir, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return '';
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

function scanForForbiddenFilesAndSecrets(dirPath) {
  const publicFirebaseApiKey = getPublicFirebaseWebApiKey();
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '.data' || entry.name === 'ah-data') {
          throw new Error(`Forbidden runtime data folder found inside package: ${fullPath}`);
        }
        stack.push(fullPath);
        continue;
      }
      if (/^\.env/i.test(entry.name)) {
        throw new Error(`Forbidden env file found inside package: ${fullPath}`);
      }
      if (entry.name === 'AH-TRADING.zip' || /\.exe\.zip$/i.test(entry.name)) {
        throw new Error(`Recursive archive detected inside package: ${fullPath}`);
      }
      if (/\.(mjs|cjs|js|json|html)$/i.test(entry.name)) {
        const text = fs.readFileSync(fullPath, 'utf8');
        const matches = text.match(/AIza[0-9A-Za-z_-]{20,}/g) || [];
        const rel = path.relative(dirPath, fullPath).replace(/\\/g, '/');
        const isClientFirebaseConfig =
          rel === 'resources/firebase-applet-config.json' || rel.startsWith('resources/app-dist/');
        for (const match of matches) {
          if (isClientFirebaseConfig && publicFirebaseApiKey && match === publicFirebaseApiKey) {
            continue;
          }
          throw new Error(`Secret leak detected inside ${fullPath}`);
        }
      }
    }
  }
}

function copyPortableReadme() {
  const srcReadme = path.join(outZipRootDir, 'README.txt');
  const dstReadme = path.join(unpackedDir, 'README.txt');
  if (fs.existsSync(srcReadme)) {
    fs.copyFileSync(srcReadme, dstReadme);
  }
}

function createZipArchive(sourceDir, destinationZip) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(destinationZip), { recursive: true });
    if (fs.existsSync(destinationZip)) {
      fs.unlinkSync(destinationZip);
    }
    const output = fs.createWriteStream(destinationZip);
    const archive = archiver('zip', { zlib: { level: 6 } });

    output.on('close', () => {
      resolve(archive.pointer());
    });
    output.on('error', reject);
    archive.on('warning', (err) => {
      if (err.code !== 'ENOENT') reject(err);
    });
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize();
  });
}

async function main() {
  ensureAppDistExists();
  await generateWindowsIcon();
  runElectronBuilderDir();
  patchExecutableResources();
  copyPortableReadme();
  scanForForbiddenFilesAndSecrets(unpackedDir);

  const bytesWritten = await createZipArchive(unpackedDir, outZipDesktop);
  fs.mkdirSync(outZipRootDir, { recursive: true });
  fs.copyFileSync(outZipDesktop, outZipRoot);

  const sizeMb = (bytesWritten / (1024 * 1024)).toFixed(2);
  console.log(`[AH TRADING Portable] Built ${outZipDesktop} (${sizeMb} MB)`);
  console.log(`[AH TRADING Portable] Copied deliverable -> ${outZipRoot}`);
}

main().catch((err) => {
  console.error('[AH TRADING Portable] Build failed:', err);
  process.exit(1);
});
