const { contextBridge, ipcRenderer } = require('electron');

/**
 * Secure bridge between the React renderer and Electron main process.
 * Only explicitly exposed APIs are accessible in the renderer (contextIsolation: true).
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // Terminal identity
  terminalId: process.env.TERMINAL_ID ?? 'KIOSK-001',

  // Receive RFID scan events from main process
  onRfidScan: (callback) => {
    const handler = (_event, uid) => callback(uid);
    ipcRenderer.on('rfid-scan', handler);
    // Return cleanup function
    return () => ipcRenderer.removeListener('rfid-scan', handler);
  },

  // Print receipt
  printReceipt: (receiptJson) =>
    ipcRenderer.invoke('print-receipt', receiptJson),

  // Check printer status
  checkPrinter: () =>
    ipcRenderer.invoke('check-printer'),

  // Platform info
  platform: process.platform,
});
