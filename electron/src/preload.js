const { contextBridge, ipcRenderer } = require('electron');

/**
 * Secure bridge — only explicitly listed APIs reach the renderer.
 * contextIsolation: true means Node.js is never accessible in React.
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // ── Identity ───────────────────────────────────────────────
  terminalId: process.env.TERMINAL_ID ?? 'KIOSK-001',
  platform:   process.platform,

  // ── RFID ──────────────────────────────────────────────────
  onRfidScan: (callback) => {
    const handler = (_event, uid) => callback(uid);
    ipcRenderer.on('rfid-scan', handler);
    return () => ipcRenderer.removeListener('rfid-scan', handler);
  },

  // ── Printing ───────────────────────────────────────────────
  // Customer receipt → kiosk-side printer
  printCustomerReceipt: (receiptJson) =>
    ipcRenderer.invoke('print-customer-receipt', receiptJson),

  // Kitchen Order Ticket (KOT) → kitchen printer
  printKitchenTicket: (receiptJson) =>
    ipcRenderer.invoke('print-kitchen-ticket', receiptJson),

  // Check both printers
  checkPrinters: () =>
    ipcRenderer.invoke('check-printers'),
});
