const { app, BrowserWindow, ipcMain, session } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');

const isDev      = process.env.NODE_ENV !== 'production';
const TERMINAL_ID = process.env.TERMINAL_ID ?? 'KIOSK-001';

let mainWindow = null;
let rfidReader  = null;

// ─────────────────────────────────────────────────────────────
//  PRINTER SETUP
//  customerPrinter — kiosk-side printer (USB or TCP)
//  kitchenPrinter  — kitchen printer (TCP, Bluetooth serial, or USB)
// ─────────────────────────────────────────────────────────────
const { ThermalPrinter, PrinterTypes, CharacterSet } = require('node-thermal-printer');

let customerPrinter = null;
let kitchenPrinter  = null;

function createPrinter(interfaceStr, widthChars) {
  return new ThermalPrinter({
    type:                    PrinterTypes.EPSON,
    interface:               interfaceStr,
    characterSet:            CharacterSet.PC437_USA,
    removeSpecialCharacters: false,
    lineCharacter:           '-',
    width:                   parseInt(widthChars, 10) || 48,
  });
}

function initPrinters() {
  // Customer receipt printer — connected to the kiosk PC
  // Default: USB on Windows  →  //USB001
  // Or TCP:                  →  tcp://192.168.1.100:9100
  const custIface = process.env.CUSTOMER_PRINTER_INTERFACE ?? 'tcp://192.168.1.100:9100';
  const custWidth = process.env.CUSTOMER_PRINTER_WIDTH     ?? '48';

  // Kitchen ticket printer — separate printer in kitchen
  // Wired TCP:               →  tcp://192.168.1.101:9100
  // Bluetooth serial (COM):  →  //COM6  (pair device first, note the COM port)
  // USB direct:              →  //USB002
  const kitchenIface = process.env.KITCHEN_PRINTER_INTERFACE ?? 'tcp://192.168.1.101:9100';
  const kitchenWidth = process.env.KITCHEN_PRINTER_WIDTH     ?? '48';

  try {
    customerPrinter = createPrinter(custIface, custWidth);
    console.log(`[Printer] Customer printer: ${custIface}`);
  } catch (err) {
    console.warn('[Printer] Customer printer init failed:', err.message);
  }

  try {
    kitchenPrinter = createPrinter(kitchenIface, kitchenWidth);
    console.log(`[Printer] Kitchen printer:  ${kitchenIface}`);
  } catch (err) {
    console.warn('[Printer] Kitchen printer init failed:', err.message);
  }
}

// ─────────────────────────────────────────────────────────────
//  RECEIPT RENDERING
// ─────────────────────────────────────────────────────────────

async function renderCustomerReceipt(p, receipt) {
  p.clear();
  // Header
  p.alignCenter();
  p.bold(true);
  p.setTextSize(1, 1);
  p.println(receipt.canteenName || 'Canteen');
  p.bold(false);
  if (receipt.canteenAddress) p.println(receipt.canteenAddress);
  if (receipt.gstin)          p.println(`GSTIN: ${receipt.gstin}`);
  p.drawLine();

  // Order info
  p.alignLeft();
  p.println(`Receipt : ${receipt.receiptNumber}`);
  p.println(`Order # : ${receipt.orderNumber}`);
  p.println(`Date    : ${new Date(receipt.date).toLocaleString('en-IN')}`);
  p.println(`Customer: ${receipt.customerName}`);
  if (receipt.stationName) p.println(`Counter : ${receipt.stationName}`);
  p.println(`Type    : ${(receipt.orderType || '').replace('_', '-').toUpperCase()}`);
  p.drawLine();

  // Items
  for (const item of receipt.items) {
    p.tableCustom([
      { text: `${item.qty}x ${item.name}`, align: 'LEFT',  width: 0.68 },
      { text: `${item.lineTotal.toFixed(2)}`, align: 'RIGHT', width: 0.32 },
    ]);
    // Show unit below item name
    p.println(`   [${item.unit || '1 Portion'}]`);
    if (item.specialInstructions) {
      p.println(`   >> ${item.specialInstructions}`);
    }
  }
  p.drawLine();

  // Totals
  p.tableCustom([
    { text: 'Subtotal',     align: 'LEFT',  width: 0.6 },
    { text: `${receipt.subtotal.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
  ]);
  if (receipt.discountAmount > 0) {
    p.tableCustom([
      { text: 'Discount',   align: 'LEFT',  width: 0.6 },
      { text: `-${receipt.discountAmount.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
    ]);
  }
  if ((receipt.cgstAmount || 0) > 0) {
    p.tableCustom([
      { text: `CGST (${receipt.cgstRate}%)`, align: 'LEFT',  width: 0.6 },
      { text: `${receipt.cgstAmount.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
    ]);
    p.tableCustom([
      { text: `SGST (${receipt.sgstRate}%)`, align: 'LEFT',  width: 0.6 },
      { text: `${receipt.sgstAmount.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
    ]);
  }
  p.drawLine();
  p.bold(true);
  p.tableCustom([
    { text: 'TOTAL',        align: 'LEFT',  width: 0.6 },
    { text: `${receipt.grandTotal.toFixed(2)}`, align: 'RIGHT', width: 0.4 },
  ]);
  p.bold(false);
  p.println(`Payment : ${(receipt.paymentMethod || '').replace(/_/g, ' ').toUpperCase()}`);
  p.drawLine();
  p.alignCenter();
  p.println('Thank you! Enjoy your meal.');
  p.newLine();
  p.cut();
  await p.execute();
}

async function renderKitchenTicket(p, receipt) {
  p.clear();
  // Large bold order number — most important info for kitchen
  p.alignCenter();
  p.bold(true);
  p.setTextSize(2, 2);
  p.println(`#${receipt.orderNumber}`);
  p.setTextSize(1, 1);
  p.bold(false);
  p.drawLine();

  // Order meta
  p.alignLeft();
  p.println(`Time    : ${new Date(receipt.date).toLocaleTimeString('en-IN')}`);
  p.println(`Customer: ${receipt.customerName}`);
  if (receipt.stationName) p.println(`Counter : ${receipt.stationName}`);
  p.println(`Type    : ${(receipt.orderType || '').replace('_', '-').toUpperCase()}`);
  p.drawLine();

  // Items — large and clear
  p.setTextSize(1, 1);
  for (const item of receipt.items) {
    p.bold(true);
    p.println(`${item.qty}x  ${item.name}`);
    p.bold(false);
    if (item.specialInstructions) {
      p.println(`     >> ${item.specialInstructions}`);
    }
  }
  p.drawLine();
  p.alignCenter();
  p.println(`KT: ${receipt.receiptNumber || receipt.orderNumber}`);
  p.newLine();
  p.cut();
  await p.execute();
}

// ─────────────────────────────────────────────────────────────
//  IPC HANDLERS
// ─────────────────────────────────────────────────────────────

ipcMain.handle('get-terminal-id', () => TERMINAL_ID);

// Print customer receipt on kiosk printer
ipcMain.handle('print-customer-receipt', async (_event, receiptJson) => {
  if (!customerPrinter) {
    return { success: false, error: 'Customer printer not configured. Check CUSTOMER_PRINTER_INTERFACE in .env.' };
  }
  try {
    await renderCustomerReceipt(customerPrinter, receiptJson);
    return { success: true };
  } catch (err) {
    console.error('[Printer] Customer receipt failed:', err.message);
    return { success: false, error: err.message };
  }
});

// Print KOT on kitchen printer
ipcMain.handle('print-kitchen-ticket', async (_event, receiptJson) => {
  if (!kitchenPrinter) {
    return { success: false, error: 'Kitchen printer not configured. Check KITCHEN_PRINTER_INTERFACE in .env.' };
  }
  try {
    await renderKitchenTicket(kitchenPrinter, receiptJson);
    return { success: true };
  } catch (err) {
    console.error('[Printer] Kitchen ticket failed:', err.message);
    return { success: false, error: err.message };
  }
});

// Check both printers
ipcMain.handle('check-printers', async () => {
  const check = async (p, name) => {
    if (!p) return { connected: false, error: 'Not configured' };
    try {
      const connected = await p.isPrinterConnected();
      return { connected };
    } catch (err) {
      return { connected: false, error: err.message };
    }
  };
  return {
    customer: await check(customerPrinter, 'customer'),
    kitchen:  await check(kitchenPrinter,  'kitchen'),
  };
});

// Legacy: keep old 'print-receipt' for backward compatibility
ipcMain.handle('print-receipt', async (_event, receiptJson) => {
  if (receiptJson.receiptType === 'kitchen_ticket') {
    return ipcMain.emit('print-kitchen-ticket', null, receiptJson);
  }
  return ipcMain.emit('print-customer-receipt', null, receiptJson);
});

// ─────────────────────────────────────────────────────────────
//  RFID HID READER
// ─────────────────────────────────────────────────────────────

function initRfidReader() {
  try {
    const HID     = require('node-hid');
    const devices = HID.devices();
    const rfidDevice = devices.find((d) => d.vendorId === 0x072F); // ACS default

    if (!rfidDevice) {
      console.warn('[RFID] Reader not found. Card scanning disabled.');
      return;
    }

    rfidReader = new HID.HID(rfidDevice.vendorId, rfidDevice.productId);
    console.log(`[RFID] Reader connected: ${rfidDevice.product}`);

    let buffer = '';
    rfidReader.on('data', (data) => {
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

    rfidReader.on('error', (err) => console.error('[RFID] Error:', err));
  } catch (err) {
    console.warn('[RFID] Init failed:', err.message);
  }
}

// ─────────────────────────────────────────────────────────────
//  KIOSK WINDOW
// ─────────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width:           1080,
    height:          1920,
    fullscreen:      !isDev,
    kiosk:           !isDev,
    frame:           isDev,
    autoHideMenuBar: true,
    webPreferences: {
      preload:          path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration:  false,
      sandbox:          true,
      webSecurity:      true,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'undocked' });
  } else {
    mainWindow.loadFile(path.join(process.resourcesPath, 'app/frontend/index.html'));
  }

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? 'http://localhost:5173' : 'file://';
    if (!url.startsWith(allowed)) event.preventDefault();
  });

  if (!isDev) {
    mainWindow.webContents.on('devtools-opened', () => mainWindow.webContents.closeDevTools());
    mainWindow.webContents.on('context-menu',   (e) => e.preventDefault());
  }
}

// ─────────────────────────────────────────────────────────────
//  AUTO-UPDATE
// ─────────────────────────────────────────────────────────────

function setupAutoUpdate() {
  if (isDev) return;
  autoUpdater.checkForUpdatesAndNotify();
  autoUpdater.on('update-downloaded', () => {
    setTimeout(() => autoUpdater.quitAndInstall(false, true), 5000);
  });
  setInterval(() => autoUpdater.checkForUpdatesAndNotify(), 4 * 60 * 60 * 1000);
}

// ─────────────────────────────────────────────────────────────
//  APP LIFECYCLE
// ─────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' http://localhost:4000 https://api.razorpay.com",
        ],
      },
    });
  });

  createWindow();
  initRfidReader();
  initPrinters();
  setupAutoUpdate();
});

app.on('window-all-closed', () => {
  if (rfidReader) rfidReader.close();
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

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
