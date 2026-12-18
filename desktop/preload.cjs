const { contextBridge } = require('electron');
const pkg = require('./package.json');

contextBridge.exposeInMainWorld('ahDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: pkg.version || '1.0.0',
});
