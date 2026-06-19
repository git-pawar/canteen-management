# Thermal Printer Integration Guide

## Supported Printers
- Epson TM-T20, TM-T88 series (58mm / 80mm)
- Star Micronics TSP100, TSP650
- Any ESC/POS compatible thermal printer

## Connection Methods

| Method     | Config Value                  | Notes                          |
|------------|-------------------------------|--------------------------------|
| TCP/IP     | `tcp://192.168.1.100:9100`    | Recommended for kiosk          |
| USB        | `//USB001`                    | Windows COM port               |
| Serial     | `//COM3`                      | For older printers             |

## Configuration
Set in `.env` on the kiosk machine:
```env
PRINTER_INTERFACE=tcp://192.168.1.100:9100
PRINTER_WIDTH=48    # 48 chars for 80mm, 32 for 58mm
```

## Library
`node-thermal-printer` v4.3.3 — already in `electron/package.json`

## Receipt Format
```
================================
        COMPANY CANTEEN
   123 Street, City - 400001
   GSTIN: 27XXXXX1234Z1ZV
================================
Receipt: RCP-20240601-00042
Order: #1042
Date: 01/06/2024 12:30:15
Customer: Ashish Pawar
Counter: Counter 1
--------------------------------
2x Veg Burger          ₹160.00
1x Cold Coffee          ₹80.00
   Note: Extra ice
--------------------------------
Subtotal:              ₹240.00
CGST (9%):              ₹21.60
SGST (9%):              ₹21.60
--------------------------------
TOTAL:                 ₹283.20
Payment: RFID WALLET
================================
    Thank you! Enjoy your meal.
[cut]
```

## KT (Kitchen Ticket) Format
```
================================
      ORDER #1042         [BOLD]
================================
Date: 12:30:15
Customer: Ashish Pawar
Counter: Counter 1
Type: Dine-in
--------------------------------
2x Veg Burger
   Extra sauce
1x Cold Coffee
   Extra ice
================================
[cut]
```

## Print Timing
- KT must print within 3 seconds of order confirmation
- Receipt can print within 5 seconds
- Print queue retries on failure (up to 3 attempts)
- Receipt status tracked in `receipts.printer_status`

## IPC from Renderer
```ts
// React component → Electron main process
const result = await window.electronAPI.printReceipt(receiptJson);
if (!result.success) {
  console.error('Print failed:', result.error);
}
```

## Troubleshooting
| Error | Cause | Fix |
|-------|-------|-----|
| ECONNREFUSED | Printer offline/wrong IP | Check printer IP and network |
| Paper jam | — | Clear jam, re-attempt print |
| Wrong encoding | Character set mismatch | Set `CharacterSet.PC437_USA` |
| Printer not found | USB not connected | Check USB cable, restart app |
