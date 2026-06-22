/**
 * usePrint — unified printing hook.
 *
 * In Electron (production kiosk):
 *   - Customer receipt → window.electronAPI.printCustomerReceipt(json)
 *   - KOT             → window.electronAPI.printKitchenTicket(json)
 *
 * In browser (dev / guest web mode):
 *   - Falls back to window.print() using a formatted HTML receipt rendered
 *     in a hidden iframe so it doesn't interrupt the kiosk UI.
 */

import { useCallback } from 'react';
import { api } from '../lib/api';
import toast from 'react-hot-toast';

export type PrintType = 'customer_receipt' | 'kitchen_ticket';

interface PrintResult {
  success: boolean;
  error?: string;
  fallback?: boolean; // true when browser print was used instead of Electron
}

// ── Browser fallback: render receipt HTML in hidden iframe ──
function browserPrint(content: object, type: PrintType): void {
  const c = content as any;
  const isKOT = type === 'kitchen_ticket';

  const items = (c.items ?? [])
    .map((i: any) =>
      `<tr>
        <td style="padding:3px 6px">
          ${i.qty}×&nbsp;${i.name}
          <span style="color:#888;font-size:11px">&nbsp;[${i.unit || '1 Portion'}]</span>
          ${i.specialInstructions ? `<br/><small style="color:#666">&nbsp;&nbsp;&gt;&gt;&nbsp;${i.specialInstructions}</small>` : ''}
        </td>
        ${isKOT ? '' : `<td style="padding:3px 6px;text-align:right">₹${Number(i.lineTotal).toFixed(2)}</td>`}
      </tr>`
    )
    .join('');

  const html = isKOT
    ? `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        body{font-family:monospace;width:300px;margin:0;padding:8px}
        .order{font-size:36px;font-weight:bold;text-align:center;margin:8px 0}
        hr{border:1px dashed #999}
        table{width:100%;border-collapse:collapse}
        td{vertical-align:top}
        .item-name{font-size:18px;font-weight:bold;padding:4px 0}
        @media print{@page{margin:0;size:80mm auto}}
      </style></head><body>
        <div class="order">#${c.orderNumber}</div>
        <p style="text-align:center;margin:2px 0">${new Date(c.date).toLocaleTimeString('en-IN')}</p>
        <p style="text-align:center;margin:2px 0">${c.customerName}</p>
        ${c.stationName ? `<p style="text-align:center;margin:2px 0">Counter: ${c.stationName}</p>` : ''}
        <p style="text-align:center;margin:2px 0;text-transform:uppercase">${(c.orderType || '').replace('_','-')}</p>
        <hr/>
        <table>
          ${(c.items ?? []).map((i: any) => `
            <tr>
              <td>
                <div class="item-name">${i.qty}× ${i.name}</div>
                <div style="font-size:12px;color:#555;padding-left:8px">[${i.unit || '1 Portion'}]</div>
                ${i.specialInstructions ? `<div style="font-size:11px;color:#777;padding-left:8px">&gt;&gt; ${i.specialInstructions}</div>` : ''}
              </td>
            </tr>`).join('')}
        </table>
        <hr/>
        <p style="text-align:center;font-size:11px">KT: ${c.receiptNumber ?? c.orderNumber}</p>
      </body></html>`
    : `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        body{font-family:monospace;width:300px;margin:0;padding:8px;font-size:13px}
        .title{text-align:center;font-weight:bold;font-size:16px}
        hr{border:1px dashed #999}
        table{width:100%;border-collapse:collapse}
        td{vertical-align:top;padding:2px 4px}
        .right{text-align:right}
        .total{font-weight:bold;font-size:15px}
        @media print{@page{margin:0;size:80mm auto}}
      </style></head><body>
        <p class="title">${c.canteenName}</p>
        ${c.canteenAddress ? `<p style="text-align:center;margin:2px 0;font-size:11px">${c.canteenAddress}</p>` : ''}
        ${c.gstin ? `<p style="text-align:center;margin:2px 0;font-size:11px">GSTIN: ${c.gstin}</p>` : ''}
        <hr/>
        <table>
          <tr><td>Receipt</td><td class="right">${c.receiptNumber}</td></tr>
          <tr><td>Order #</td><td class="right">${c.orderNumber}</td></tr>
          <tr><td>Date</td><td class="right">${new Date(c.date).toLocaleString('en-IN')}</td></tr>
          <tr><td>Customer</td><td class="right">${c.customerName}</td></tr>
          ${c.stationName ? `<tr><td>Counter</td><td class="right">${c.stationName}</td></tr>` : ''}
        </table>
        <hr/>
        <table>${items}</table>
        <hr/>
        <table>
          <tr><td>Subtotal</td><td class="right">₹${Number(c.subtotal).toFixed(2)}</td></tr>
          ${c.discountAmount > 0 ? `<tr><td>Discount</td><td class="right">-₹${Number(c.discountAmount).toFixed(2)}</td></tr>` : ''}
          ${c.cgstAmount > 0 ? `
            <tr><td>CGST (${c.cgstRate}%)</td><td class="right">₹${Number(c.cgstAmount).toFixed(2)}</td></tr>
            <tr><td>SGST (${c.sgstRate}%)</td><td class="right">₹${Number(c.sgstAmount).toFixed(2)}</td></tr>
          ` : ''}
          <tr class="total"><td>TOTAL</td><td class="right">₹${Number(c.grandTotal).toFixed(2)}</td></tr>
          <tr><td>Payment</td><td class="right">${(c.paymentMethod || '').replace(/_/g,' ').toUpperCase()}</td></tr>
        </table>
        <hr/>
        <p style="text-align:center;font-size:11px">Thank you! Enjoy your meal.</p>
      </body></html>`;

  // Print in hidden iframe so it doesn't navigate the kiosk window
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px';
  document.body.appendChild(iframe);
  iframe.contentDocument!.open();
  iframe.contentDocument!.write(html);
  iframe.contentDocument!.close();
  iframe.contentWindow!.focus();
  iframe.contentWindow!.print();
  setTimeout(() => document.body.removeChild(iframe), 2000);
}

// ── Main hook ────────────────────────────────────────────────

export function usePrint() {
  const isElectron = typeof (window as any).electronAPI !== 'undefined';

  /**
   * printReceipt — fetches the stored receipt from the API and prints it.
   * @param orderId  The order whose receipts to print
   * @param type     'customer_receipt' | 'kitchen_ticket'
   * @param silent   If true, suppress toast on success (good for auto-print)
   */
  const printReceipt = useCallback(async (
    orderId: string,
    type: PrintType,
    silent = false,
  ): Promise<PrintResult> => {
    try {
      // Fetch receipt content from backend
      const { data } = await api.get(`/orders/${orderId}`);
      const receipts: any[] = data.order?.receipts ?? [];
      const receipt = receipts.find((r: any) => r.receiptType === type);

      if (!receipt) {
        // Receipt not generated yet (async generation in progress) — retry once
        await new Promise((r) => setTimeout(r, 1500));
        const retry = await api.get(`/orders/${orderId}`);
        const retryReceipts: any[] = retry.data.order?.receipts ?? [];
        const found = retryReceipts.find((r: any) => r.receiptType === type);
        if (!found) {
          toast.error(`${type === 'kitchen_ticket' ? 'KOT' : 'Receipt'} not ready yet`);
          return { success: false, error: 'Receipt not found' };
        }
        return doPrint(found.contentJson, type, found.id, isElectron, silent);
      }

      return doPrint(receipt.contentJson, type, receipt.id, isElectron, silent);
    } catch (err: any) {
      const msg = `Print failed: ${err.message ?? 'Unknown error'}`;
      toast.error(msg);
      return { success: false, error: msg };
    }
  }, [isElectron]);

  /**
   * printRawContent — print a pre-built receipt JSON directly (no API fetch).
   * Used by admin Orders screen where we already have the order data.
   */
  const printRawContent = useCallback(async (
    content: object,
    type: PrintType,
    receiptId?: string,
    silent = false,
  ): Promise<PrintResult> => {
    return doPrint(content, type, receiptId, isElectron, silent);
  }, [isElectron]);

  return { printReceipt, printRawContent, isElectron };
}

// ── Internal print dispatcher ─────────────────────────────────
async function doPrint(
  content: object,
  type: PrintType,
  receiptId: string | undefined,
  isElectron: boolean,
  silent: boolean,
): Promise<PrintResult> {
  if (isElectron) {
    // Send to the correct Electron IPC handler
    const fn = type === 'kitchen_ticket'
      ? (window as any).electronAPI.printKitchenTicket
      : (window as any).electronAPI.printCustomerReceipt;

    const result = await fn(content);

    if (result.success) {
      // Mark printed in backend (fire-and-forget)
      if (receiptId) {
        api.patch(`/receipts/${receiptId}/printed`).catch(() => {});
      }
      if (!silent) toast.success(type === 'kitchen_ticket' ? 'KOT sent to kitchen printer' : 'Receipt printed');
      return { success: true };
    } else {
      toast.error(`Printer error: ${result.error}`);
      return { success: false, error: result.error };
    }
  }

  // Browser fallback (dev mode or web deployment)
  browserPrint(content, type);
  if (!silent) toast.success(type === 'kitchen_ticket' ? 'KOT sent to print' : 'Receipt sent to print', { icon: '🖨️' });
  return { success: true, fallback: true };
}
