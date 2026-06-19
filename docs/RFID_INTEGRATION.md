# RFID Integration Guide — Windows Kiosk via Electron

## Hardware Requirements

| Component     | Recommended                       | Notes                          |
|---------------|-----------------------------------|--------------------------------|
| RFID Reader   | ACR122U (ACS), ID Tech, HID Omnikey | Must support HID keyboard emulation mode |
| Interface     | USB HID                           | Web USB / node-hid             |
| Card Type     | ISO 14443 Type A/B (Mifare Classic / DESFire) | 13.56 MHz NFC |

## Setup on Windows Kiosk

### 1. Reader Mode
Set the reader to **HID Keyboard Emulation** mode (via manufacturer utility):
- The reader outputs card UID as keystrokes terminated with `\r`
- No driver installation required in this mode
- Alternative: use `node-hid` for raw HID data (see Electron main.js)

### 2. Electron HID Access
```js
// electron/src/main.js — already implemented
const HID = require('node-hid');
const rfidDevice = HID.devices().find(d => d.vendorId === 0x072F); // ACS vendor ID
const reader = new HID.HID(rfidDevice.vendorId, rfidDevice.productId);

reader.on('data', (data) => {
  // HID scan codes to ASCII conversion
  // Carriage return = end of UID string
  mainWindow.webContents.send('rfid-scan', uid);
});
```

### 3. Frontend Reception
```ts
// Electron preload.js exposes:
window.electronAPI.onRfidScan((uid: string) => {
  // dispatch RFID scan to backend
});

// IdleScreen.tsx listens via CustomEvent 'rfid-scan'
window.addEventListener('rfid-scan', (e: CustomEvent<string>) => {
  handleCardScan(e.detail);
});
```

### 4. Card UID Hashing (Security)
```ts
// backend/src/services/rfid.service.ts
import crypto from 'crypto';
function hashCardUid(uid: string): string {
  return crypto.createHash('sha256').update(uid.toUpperCase().trim()).digest('hex');
}
// The raw UID is NEVER stored — only the SHA-256 hash
```

### 5. Scan Flow Sequence
```
Card tap
  → Electron HID reader detects UID
  → main.js sends IPC 'rfid-scan' event to renderer
  → preload.js bridges to window.electronAPI.onRfidScan
  → IdleScreen dispatches POST /api/v1/rfid/scan { rawUid, terminalId }
  → Backend hashes UID, looks up rfid_cards, checks rate limit (Redis)
  → Returns { result, employeeId, employeeName, walletBalance }
  → Frontend transitions: Idle → Welcome → Menu
```

### 6. Rate Limiting
- 5 failed scans per card per 60 seconds (Redis counter)
- On lockout: show "Too many attempts" error for 60s
- Successful scan resets counter

### 7. Common Vendor IDs
| Manufacturer | Vendor ID (hex) |
|---|---|
| ACS (ACR122U) | 0x072F |
| HID Global    | 0x076B |
| Identiv        | 0x04E6 |
| ID Tech        | 0x0ACD |

Change `vendorId` in `electron/src/main.js` to match your hardware.

### 8. Testing Without Hardware
```js
// Simulate RFID scan from DevTools console:
window.dispatchEvent(new CustomEvent('rfid-scan', { detail: 'TESTUID123' }));
```

Or via Electron menu in dev mode:
```js
mainWindow.webContents.send('rfid-scan', 'TESTUID123456');
```
