# RFID Integration Guide — How Card Scanning Works

## The Complete Flow (End to End)

```
Physical card tap
      │
      ▼
┌─────────────────────────────────────────────────────────┐
│  RFID READER (USB HID device)                           │
│  e.g. ACR122U plugged into the kiosk PC via USB         │
│  Configured in "keyboard emulation" mode                │
│  → outputs card UID as keypresses ending with \r        │
└────────────────────────┬────────────────────────────────┘
                         │  USB HID data
                         ▼
┌─────────────────────────────────────────────────────────┐
│  ELECTRON MAIN PROCESS  (electron/src/main.js)          │
│                                                         │
│  initRfidReader()                                       │
│    const HID = require('node-hid')                      │
│    reader.on('data', (data) => {                        │
│      // accumulates chars until \r (end of UID)         │
│      mainWindow.webContents.send('rfid-scan', uid)      │
│    })                                                   │
└────────────────────────┬────────────────────────────────┘
                         │  Electron IPC (ipcRenderer)
                         ▼
┌─────────────────────────────────────────────────────────┐
│  PRELOAD SCRIPT  (electron/src/preload.js)              │
│                                                         │
│  contextBridge.exposeInMainWorld('electronAPI', {       │
│    onRfidScan: (callback) => {                          │
│      ipcRenderer.on('rfid-scan', (_event, uid) => {    │
│        callback(uid)   // fires in React renderer       │
│      })                                                 │
│    }                                                    │
│  })                                                     │
└────────────────────────┬────────────────────────────────┘
                         │  window.electronAPI.onRfidScan(cb)
                         ▼
┌─────────────────────────────────────────────────────────┐
│  REACT FRONTEND  (IdleScreen.tsx)                       │
│                                                         │
│  useEffect(() => {                                      │
│    // Source 1: Electron (production)                   │
│    window.electronAPI?.onRfidScan((uid) => {            │
│      handleCardScan(uid)                                │
│    })                                                   │
│    // Source 2: CustomEvent (dev / simulation)          │
│    window.addEventListener('rfid-scan', (e) => {        │
│      handleCardScan(e.detail)                           │
│    })                                                   │
│  }, [])                                                 │
└────────────────────────┬────────────────────────────────┘
                         │  POST /api/v1/rfid/scan
                         │  { rawUid: "AB12CD34", terminalId: "KIOSK-001" }
                         ▼
┌─────────────────────────────────────────────────────────┐
│  BACKEND API  (rfid.routes.ts → rfid.service.ts)        │
│                                                         │
│  1. SHA-256 hash the rawUid (never store plaintext)     │
│  2. Check Redis rate-limit (5 failures/min per card)    │
│  3. Look up rfid_cards table by hash                    │
│  4. Check card status (active / blocked / expired)      │
│  5. Check employee account (active, not deleted)        │
│  6. Return { result, employeeName, walletBalance }      │
└────────────────────────┬────────────────────────────────┘
                         │  { result: "success", employeeName: "Ashish", walletBalance: 350 }
                         ▼
┌─────────────────────────────────────────────────────────┐
│  FRONTEND SESSION  (sessionSlice.ts)                    │
│                                                         │
│  dispatch(startSession({ employeeId, employeeName,      │
│                          walletBalance }))              │
│  navigate('/welcome')  → then '/menu'                   │
└─────────────────────────────────────────────────────────┘
```

---

## Part 1 — Hardware Setup

### Recommended RFID Readers
| Reader | Interface | Mode needed | Price |
|--------|-----------|-------------|-------|
| ACR122U (ACS) | USB | Keyboard Emulation | ~₹2,500 |
| ACR1252U (ACS) | USB | Keyboard Emulation | ~₹3,500 |
| HID OMNIKEY 5022 | USB | Keyboard Emulation | ~₹4,000 |
| Elatec TWN4 | USB | Keyboard Emulation | ~₹6,000 |

### Card Types Supported
- **Mifare Classic 1K / 4K** (most common office access cards)
- **Mifare DESFire EV1/EV2** (higher security)
- **ISO 14443 Type A/B** (any 13.56 MHz NFC card)

### Step 1 — Configure Reader to Keyboard Emulation Mode
This is the simplest mode — the reader acts like a USB keyboard, typing the card UID as text and pressing Enter when done. No drivers needed.

**For ACR122U** — use the ACR122U Tool from [ACS website](https://www.acs.com.hk):
1. Install ACS Unified SDK
2. Open "ACR122U Tool" → "Firmware & Config" tab
3. Set output mode to **"USB HID Keyboard"**
4. Set suffix to **CR (carriage return)**
5. Click Apply & Save

**For other readers** — consult the manufacturer's configuration utility. Look for:
- "HID Keyboard Emulation mode"
- "Output format: Decimal" or "Hexadecimal" (note which — update code to match)
- "Suffix: CR" or "\r"

### Step 2 — Test Keyboard Mode (before any code)
1. Open Notepad
2. Plug in the reader
3. Tap a card
4. You should see characters appear in Notepad followed by a new line (Enter)
5. That string is your card UID

---

## Part 2 — Software Architecture

### How Electron reads the card (node-hid)

```js
// electron/src/main.js — initRfidReader()

const HID = require('node-hid');

// List all connected HID devices to find yours:
// console.log(HID.devices()); // run once to see vendorId/productId

const rfidDevice = HID.devices().find(d => d.vendorId === 0x072F); // ACS
const reader = new HID.HID(rfidDevice.vendorId, rfidDevice.productId);

let buffer = '';
reader.on('data', (data) => {
  // data is a Buffer of HID scan codes
  // data[2] is the keycode; 0 = no key
  const char = data[2] !== 0 ? String.fromCharCode(data[2]) : '';

  if (char === '\r' || char === '\n') {
    // End of card UID — send to React renderer via IPC
    if (buffer.length > 0) {
      mainWindow.webContents.send('rfid-scan', buffer.trim());
      buffer = '';
    }
  } else {
    buffer += char;
  }
});
```

> **Note:** If your reader uses HEX output mode (e.g. `A3B2C1D0`) instead of decimal,
> the string will look different. Both work — the backend just hashes whatever string it receives.

### Finding your reader's vendorId / productId

Run this once in a Node.js script to list all HID devices:
```js
const HID = require('node-hid');
HID.devices().forEach(d => {
  console.log(`${d.manufacturer} - ${d.product}  vendorId:0x${d.vendorId.toString(16)}  productId:0x${d.productId.toString(16)}`);
});
```

Common vendor IDs:
| Manufacturer | vendorId |
|---|---|
| ACS (ACR122U, ACR1252U) | `0x072F` |
| HID Global | `0x076B` |
| Identiv | `0x04E6` |
| ID Tech | `0x0ACD` |
| Elatec | `0x0B81` |

Update `electron/src/main.js` line:
```js
const rfidDevice = HID.devices().find(d => d.vendorId === 0x072F); // ← change this
```

---

## Part 3 — Issuing a Card to an Employee (Admin Steps)

Before an employee can use their card, an Admin must register it:

### Via Admin UI (recommended)
1. Log in at `http://localhost:5173/login` → `admin@canteen.local / Admin@1234`
2. Go to **RFID Cards** section in sidebar
3. Select the employee from the dropdown
4. Tap the card on the reader while the "Card UID" field is focused (keyboard emulation types the UID)
5. Click **Issue Card**

### Via API (for scripts / bulk import)
```bash
# 1. Login to get token
TOKEN=$(curl -s -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@canteen.local","password":"Admin@1234"}' \
  | jq -r '.accessToken')

# 2. Get employee UUID (replace with actual email)
EMPLOYEE_ID=$(curl -s http://localhost:4000/api/v1/users?role=employee \
  -H "Authorization: Bearer $TOKEN" \
  | jq -r '.users[0].id')

# 3. Issue card (replace rawUid with actual card UID from reader)
curl -X POST http://localhost:4000/api/v1/rfid/issue \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"rawUid\": \"AB12CD34EF56\", \"employeeId\": \"$EMPLOYEE_ID\"}"
```

---

## Part 4 — Testing Without Hardware

### Option A — "Simulate Card Scan" button (easiest)
In the browser at `http://localhost:5173`:
1. The Idle screen has a yellow **"🪪 Simulate Card Scan (Dev)"** button (only visible in dev mode)
2. Clicking it automatically issues a test card linked to the admin user and simulates a tap

### Option B — Browser DevTools console
```js
// Simulate a card scan with any UID:
window.dispatchEvent(new CustomEvent('rfid-scan', { detail: 'MYTEST123' }))
```
This fires the same `handleCardScan()` function that the real reader triggers.

### Option C — Direct API call (PowerShell)
```powershell
# First issue a test card linked to admin user:
$login = Invoke-RestMethod -Uri http://localhost:4000/api/v1/auth/login `
  -Method POST -ContentType "application/json" `
  -Body '{"email":"admin@canteen.local","password":"Admin@1234"}'

$headers = @{ Authorization = "Bearer $($login.accessToken)" }

Invoke-RestMethod -Uri http://localhost:4000/api/v1/rfid/issue `
  -Method POST -ContentType "application/json" -Headers $headers `
  -Body "{`"rawUid`":`"TESTCARD001`",`"employeeId`":`"$($login.user.id)`"}"

# Now simulate the card scan:
Invoke-RestMethod -Uri http://localhost:4000/api/v1/rfid/scan `
  -Method POST -ContentType "application/json" `
  -Body '{"rawUid":"TESTCARD001","terminalId":"KIOSK-001"}'
```

### Option D — Electron DevTools (when running Electron in dev mode)
```js
// In Electron's DevTools console, or via main process:
mainWindow.webContents.send('rfid-scan', 'TESTCARD001')
```

---

## Part 5 — Security

| Control | Implementation |
|---|---|
| UID never stored plaintext | SHA-256 hashed before DB insert |
| Rate limiting | 5 failed scans/min per card via Redis |
| Card blocking | Admin can block/deactivate any card instantly |
| Expiry | Cards have optional `expires_at` timestamp |
| Audit trail | Every scan logged in `rfid_scan_logs` table |
| Session binding | Card UID hash ≠ session token; separate JWT issued |

---

## Part 6 — Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| "RFID reader not found" in Electron logs | Wrong vendorId or reader not plugged in | Run `HID.devices()` to find correct vendorId |
| Card scans but nothing happens in UI | Reader not in keyboard emulation mode | Reconfigure reader with manufacturer tool |
| "Card not recognised" error | Card not issued to any employee | Issue the card via Admin → RFID Cards |
| Garbled characters in UID buffer | Reader using HEX mode with lowercase | Normalise in `hashCardUid()`: already does `.toUpperCase().trim()` |
| Works in Notepad but not in Electron | HID device access blocked | Run Electron as Administrator on Windows |
| `node-hid` fails to load | Missing native module | Run `npm rebuild` in electron/ directory |
