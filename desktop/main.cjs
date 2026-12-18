const { app, BrowserWindow, session, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const path = require('node:path');

app.setAppUserModelId('com.ahtraders.ahtrading');

const DEFAULT_PRODUCTION_BACKEND_URL =
  'https://ais-pre-pmcynef5gebro3xs35e3uc-1016384191330.asia-northeast1.run.app';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;
let serverProc = null;
let activePort = 3000;
let activeAppOrigin = '';
let isQuitting = false;

function resolveCentralizedBackendUrl() {
  const fromEnv = (process.env.AH_BACKEND_URL || '').trim();
  if (/^https?:\/\//i.test(fromEnv)) {
    return fromEnv.replace(/\/+$/, '');
  }
  const candidates = [
    path.join(app.getPath('userData'), 'desktop-config.json'),
    path.join(__dirname, 'desktop-config.json'),
  ];
  for (const cfgPath of candidates) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed && typeof parsed.backendUrl === 'string' && /^https?:\/\//i.test(parsed.backendUrl.trim())) {
        return parsed.backendUrl.trim().replace(/\/+$/, '');
      }
    } catch {
      // Ignore malformed optional config
    }
  }
  return DEFAULT_PRODUCTION_BACKEND_URL;
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  const defaults = { width: 1440, height: 900, isMaximized: true };
  try {
    const file = getWindowStatePath();
    if (!fs.existsSync(file)) return defaults;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      width: typeof raw.width === 'number' && raw.width >= 960 ? raw.width : defaults.width,
      height: typeof raw.height === 'number' && raw.height >= 640 ? raw.height : defaults.height,
      x: typeof raw.x === 'number' ? raw.x : undefined,
      y: typeof raw.y === 'number' ? raw.y : undefined,
      isMaximized: typeof raw.isMaximized === 'boolean' ? raw.isMaximized : defaults.isMaximized,
    };
  } catch {
    return defaults;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = win.getNormalBounds();
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        isMaximized,
      }),
      'utf8'
    );
  } catch {
    // Non-fatal state persistence error
  }
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once('error', () => resolve(false))
      .once('listening', () => {
        tester.close(() => resolve(true));
      })
      .listen(port, '127.0.0.1');
  });
}

async function resolvePort() {
  if (await isPortAvailable(3000)) return 3000;
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 3030;
      srv.close(() => resolve(port));
    });
  });
}

function checkUrlHealth(baseUrl, timeoutMs = 4500) {
  return new Promise((resolve) => {
    try {
      const target = new URL('/api/health', baseUrl);
      const client = target.protocol === 'https:' ? https : http;
      const req = client.get(target, { timeout: timeoutMs }, (res) => {
        const contentType = String(res.headers['content-type'] || '').toLowerCase();
        if (res.statusCode !== 200 || !contentType.includes('application/json')) {
          res.resume();
          resolve(false);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          if (body.length < 4096) body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve(Boolean(parsed && parsed.ok === true));
          } catch {
            resolve(false);
          }
        });
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

async function waitForServerReady(port, maxWaitMs = 45000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < maxWaitMs) {
    if (isQuitting) return false;
    if (await checkUrlHealth(`http://127.0.0.1:${port}`, 1500)) return true;
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

function startLocalBackend(port) {
  const userDataDir = app.getPath('userData');
  const dataDir = path.join(userDataDir, 'ah-data');
  const uploadsDir = path.join(userDataDir, 'ah-uploads');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  // Note: Zero server secrets are ever bundled inside the Windows desktop executable.
  const env = {
    ...process.env,
    PORT: String(port),
    AH_DATA_DIR: dataDir,
    AH_UPLOADS_DIR: uploadsDir,
  };

  if (app.isPackaged) {
    const resDir = process.resourcesPath;
    const serverEntry = path.join(resDir, 'server-bundle', 'server.mjs');
    const staticDir = path.join(resDir, 'app-dist');

    const srcFbCfg = path.join(resDir, 'firebase-applet-config.json');
    const dstFbCfg = path.join(userDataDir, 'firebase-applet-config.json');
    try {
      if (fs.existsSync(srcFbCfg) && !fs.existsSync(dstFbCfg)) {
        fs.copyFileSync(srcFbCfg, dstFbCfg);
      }
    } catch {
      // Optional copy
    }

    serverProc = spawn(process.execPath, [serverEntry], {
      cwd: userDataDir,
      env: {
        ...env,
        NODE_ENV: 'production',
        ELECTRON_RUN_AS_NODE: '1',
        AH_STATIC_DIR: staticDir,
      },
      stdio: 'pipe',
      windowsHide: true,
    });
  } else {
    const repoRoot = path.resolve(__dirname, '..');
    const tsxCli = path.join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const cmd = fs.existsSync(tsxCli) ? process.execPath : process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const args = fs.existsSync(tsxCli) ? [tsxCli, 'server.ts'] : ['tsx', 'server.ts'];
    const devEnv = fs.existsSync(tsxCli) ? { ...env, ELECTRON_RUN_AS_NODE: '1' } : env;

    serverProc = spawn(cmd, args, {
      cwd: repoRoot,
      env: devEnv,
      stdio: 'pipe',
      windowsHide: true,
    });
  }

  serverProc.stderr?.on('data', (chunk) => {
    const msg = String(chunk).trim();
    if (msg) console.error('[AH TRADING Backend]', msg);
  });
}

function stopLocalBackend() {
  if (!serverProc) return;
  try {
    serverProc.kill('SIGTERM');
  } catch {
    // Ignore already exited
  }
  serverProc = null;
}

function isTrustedMediaOrigin(rawUrl) {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (activeAppOrigin && parsed.origin === activeAppOrigin) return true;
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function configureMediaPermissions(backendOrigin) {
  const allowedPerms = new Set(['media', 'audioCapture', 'microphone', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if (!allowedPerms.has(permission)) return false;
    return isTrustedMediaOrigin(requestingOrigin) || requestingOrigin === backendOrigin;
  });
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (!allowedPerms.has(permission)) {
      callback(false);
      return;
    }
    const url = webContents?.getURL() || '';
    callback(isTrustedMediaOrigin(url));
  });
}

function resolveWindowIconPath() {
  const candidates = [
    app.isPackaged ? path.join(process.resourcesPath, 'app-dist', 'pwa-512x512.png') : '',
    path.resolve(__dirname, 'resources', 'icon.ico'),
    path.resolve(__dirname, '..', 'public', 'pwa-512x512.png'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function createMainWindow() {
  const state = loadWindowState();
  const iconPath = resolveWindowIconPath();

  mainWindow = new BrowserWindow({
    title: 'AH TRADING',
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#050505',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.loadFile(path.join(__dirname, 'splash.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (activeAppOrigin && parsed.origin === activeAppOrigin) {
        return { action: 'allow' };
      }
      if (/^https?:\/\//i.test(url)) {
        shell.openExternal(url).catch(() => undefined);
        return { action: 'deny' };
      }
    } catch {
      // Fall through
    }
    return { action: 'allow' };
  });

  mainWindow.on('close', () => saveWindowState(mainWindow));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.checkForUpdates().catch(() => undefined);
  } catch {
    // Auto-updater optional when no publish feed configured
  }
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  const centralizedUrl = resolveCentralizedBackendUrl();
  const centralizedOrigin = new URL(centralizedUrl).origin;
  activeAppOrigin = centralizedOrigin;

  configureMediaPermissions(centralizedOrigin);
  createMainWindow();

  const useLocalOnly = process.argv.includes('--local-server') || process.env.AH_DESKTOP_LOCAL === '1';
  let targetUrl = '';

  if (!useLocalOnly) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.webContents.executeJavaScript(
        `document.getElementById('status').textContent = 'Connecting to centralized AH TRADING production server...';`
      ).catch(() => undefined);
    }
    const remoteHealthy = await checkUrlHealth(centralizedUrl, 6000);
    if (remoteHealthy) {
      targetUrl = centralizedUrl;
      activeAppOrigin = centralizedOrigin;
    }
  }

  if (!targetUrl) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.webContents.executeJavaScript(
        `document.getElementById('status').textContent = 'Production server offline — starting local AH TRADING runtime...';`
      ).catch(() => undefined);
    }
    activePort = await resolvePort();
    startLocalBackend(activePort);
    const localReady = await waitForServerReady(activePort);
    if (localReady) {
      targetUrl = `http://127.0.0.1:${activePort}`;
      activeAppOrigin = targetUrl;
    }
  }

  if (targetUrl && mainWindow && !mainWindow.isDestroyed()) {
    await mainWindow.loadURL(targetUrl);
    setupAutoUpdater();
  } else if (mainWindow && !mainWindow.isDestroyed()) {
    await mainWindow.webContents.executeJavaScript(
      `document.getElementById('status').textContent = 'Unable to connect to AH TRADING server. Check your internet connection and retry.';`
    );
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  stopLocalBackend();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
