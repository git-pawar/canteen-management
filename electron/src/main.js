const { app, BrowserWindow, ipcMain, session } = require('electron');
const { autoUpdater }  = require('electron-updater');
const path = require('path');

const isDev = process.env.NODE_ENV !== 'production';
const TERMINAL_ID = process.env.TERMINAL_ID ?? 'KIOSK-001';

let mainWindow = null;
let rfidReader = null;

// ─── Kiosk window ────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    // Portrait 1080×1920 kiosk
    width:           1080,
    height:          1920,
    fullscreen:      !isDev,
    kiosk:           !isDev,
    frame:           isDev,
    autoHideMenuBar: true,
    webPreferences: {
      preload:           path.join(__dirname, 'preload.js'),
      contextIsolation:  true,
      nodeIntegration:   false,
      sandbox:           true,
      webSecurity:       true,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'undocked' });
  } else {
    mainWindow.loadFile(path.join(process.resourcesPath, 'app/frontend/index.html'));
  }

  // Block navigation away from app
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? 'http://localhost:5173' : 'file://';
    if (!url.startsWith(allowed)) event.preventDefault();
  });

  if (!isDev) {
    // Prevent DevTools in production
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools();
    });

    // Disable right-click context menu
    mainWindow.webContents.on('context-menu', (e) => e.preventDefault());
  }
}

// ─── RFID HID reader ────────────────────────────────────────
function initRfidReader() {
  try {
    const HID = require('node-hid');
    const devices = HID.devices();

    // Look for common RFID reader (ACR122U or similar HID device)
    // Vendor/product IDs must match your hardware
    const rfidDevice = devices.find((d) =>
      d.vendorId === 0x072F // ACS
    );

    if (!rfidDevice) {
      console.warn('RFID reader not found. Card scanning disabled.');
      return;
    }

    rfidReader = new HID.HID(rfidDevice.vendorId, rfidDevice.productId);
    console.log(`RFID reader connected: ${rfidDevice.product}`);

    let buffer = '';
    rfidReader.on('data', (data) => {
      // HID keyboard emulation mode: accumulate characters
      const char = data[2] !== 0 ? String.fromCharCode(data[2]) : '';
      if (char === '\r' || char === '\n') {
        if (buffer.length > 0 && mainWindow) {
          mainWindow.webContents.send('rfid-scan', buffer.trim());
          buffer = '';
        }
      } else {
        buffer += char;
      }
    });

    rfidReader.on('error', (err) => {
      console.error('RFID reader error:', err);
    });
  } catch (err) {
    console.warn('RFID HID init failed:', err.message);
  }
}

// ─── Thermal printer ─────────────────────────────────────────
const { ThermalPrinter, PrinterTypes, CharacterSet } = require('node-thermal-printer');

let printer = null;

function initPrinter() {
  try {
    printer = new ThermalPrinter({
      type:          PrinterTypes.EPSON,
      interface:     process.env.PRINTER_INTERFACE ?? 'tcp://192.168.1.100:9100',
      characterSet:  CharacterSet.PC437_USA,
      removeSpecialCharacters: false,
      lineCharacter: '-',
      width: parseInt(process.env.PRINTER_WIDTH ?? '48'),
    });
    console.log('Thermal printer initialized');
  } catch (err) {
    console.warn('Printer init failed:', err.message);
  }
}

// ─── IPC handlers ────────────────────────────────────────────

ipcMain.handle('get-terminal-id', () => TERMINAL_ID);

ipcMain.handle('print-receipt', async (_event, receiptJson) => {
  if (!printer) return { success: false, error: 'Printer not initialized' };
  try {
    await printReceipt(printer, receiptJson);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('check-printer', async () => {
  if (!printer) return { connected: false };
  try {
    const connected = await printer.isPrinterConnected();
    return { connected };
  } catch {
    return { connected: false };
  }
});

// ─── Receipt printing logic ───────────────────────────────────
async function printReceipt(p, receipt) {
  p.clear();
  p.alignCenter();
  p.bold(true);
  p.setTextSize(1, 1);
  p.println(receipt.canteenName || 'Canteen');
  p.bold(false);
  p.println(receipt.canteenAddress || '');
  if (receipt.gstin) p.println(`GSTIN: ${receipt.gstin}`);
  p.drawLine();

  if (receipt.receiptType === 'kitchen_ticket') {
    // KT — large order number
    p.setTextSize(2, 2);
    p.bold(true);
    p.alignCenter();
    p.println(`ORDER #${receipt.orderNumber}`);
    p.bold(false);
    p.setTextSize(1, 1);
  } else {
    p.println(`Receipt: ${receipt.receiptNumber}`);
    p.println(`Order: #${receipt.orderNumber}`);
  }

  p.println(`Date: ${new Date(receipt.date).toLocaleString('en-IN')}`);
  p.println(`Customer: ${receipt.customerName}`);
  if (receipt.stationName) p.println(`Counter: ${receipt.stationName}`);
  p.drawLine();

  p.alignLeft();
  for (const item of receipt.items) {
    p.tableCustom([
      { text: `${item.qty}x ${item.name}`, align: 'LEFT',  width: 0.7 },
      { text: `₹${item.lineTotal.toFixed(2)}`, align: 'RIGHT', width: 0.3 },
    ]);
    if (item.specialInstructions) {
      p.println(`  Note: ${item.specialInstructions}`);
    }
  }

  p.drawLine();

  if (receipt.receiptType === 'customer_receipt') {
    p.tableCustom([
      { text: 'Subtotal',     align: 'LEFT',  width: 0.6 },
      { text: `₹${receipt.subtotal.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
    ]);
    if (receipt.cgstAmount > 0) {
      p.tableCustom([
        { text: `CGST (${receipt.cgstRate}%)`, align: 'LEFT',  width: 0.6 },
        { text: `₹${receipt.cgstAmount.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
      ]);
      p.tableCustom([
        { text: `SGST (${receipt.sgstRate}%)`, align: 'LEFT',  width: 0.6 },
        { text: `₹${receipt.sgstAmount.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
      ]);
    }
    p.drawLine();
    p.bold(true);
    p.tableCustom([
      { text: 'TOTAL', align: 'LEFT',  width: 0.6 },
      { text: `₹${receipt.grandTotal.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
    ]);
    p.bold(false);
    p.println(`Payment: ${receipt.paymentMethod?.replace(/_/g, ' ').toUpperCase()}`);
  }

  p.drawLine();
  p.alignCenter();
  p.println('Thank you! Enjoy your meal.');
  p.cut();

  await p.execute();
}

// ─── Auto-update ─────────────────────────────────────────────
function setupAutoUpdate() {
  if (isDev) return;

  autoUpdater.checkForUpdatesAndNotify();

  autoUpdater.on('update-available', () => {
    console.log('Update available');
  });

  autoUpdater.on('update-downloaded', () => {
    console.log('Update downloaded — will install on next restart');
    setTimeout(() => autoUpdater.quitAndInstall(false, true), 5000);
  });

  // Check every 4 hours
  setInterval(() => autoUpdater.checkForUpdatesAndNotify(), 4 * 60 * 60 * 1000);
}

// ─── App lifecycle ───────────────────────────────────────────
app.whenReady().then(() => {
  // Content Security Policy
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' http://localhost:4000 https://api.razorpay.com"
        ],
      },
    });
  });

  createWindow();
  initRfidReader();
  initPrinter();
  setupAutoUpdate();
});

app.on('window-all-closed', () => {
  if (rfidReader) rfidReader.close();
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Prevent multiple instances on kiosk
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}
