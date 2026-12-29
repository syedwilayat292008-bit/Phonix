/**
 * ============================================================================
 * PHOENIX RESTRO POS - UNIVERSAL PRINT ENGINE (src/utils/print.ts)
 * ============================================================================
 * Supports:
 *  - 80mm Standard POS Thermal Receipt & KOT (Kitchen Order Ticket)
 *  - 58mm Compact POS Thermal Receipt & KOT
 *  - A4 Corporate Tax Invoice
 *  - A4 Purchase Order & Goods Receipt Note (GRN) / Expense Voucher
 *  - A4 Daily Sales & Shift Z-Report
 *  - A4 Master Inventory Stock Ledger Report
 * 
 * Target Environment: LAN Browser / Electron / Desktop POS Terminals
 * No external heavy bundle dependencies. High-contrast pure vector print.
 * ============================================================================
 */

export type ThermalPaperSize = '80mm' | '58mm';
export type PageLayoutSize = ThermalPaperSize | 'a4';

/* -------------------------------------------------------------------------- */
/*                               DATA INTERFACES                              */
/* -------------------------------------------------------------------------- */

export interface PrintBusinessProfile {
  name?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  taxNumber?: string; // NTN / STRN / GST / VAT
  fbrPosId?: string;
  currency?: string;
  receiptFooterMessage?: string;
  logoUrl?: string;
}

export interface PrintOrderItemExtra {
  id?: string;
  name: string;
  price: number;
  quantity?: number;
}

export interface PrintOrderItem {
  id: string;
  name: string;
  variant?: string;
  image?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  category?: string;
  kitchenNotes?: string;
  selectedFlavors?: string[];
  extras?: PrintOrderItemExtra[];
}

export interface ThermalReceiptData {
  paperSize?: ThermalPaperSize;
  business: PrintBusinessProfile;
  invoiceNumber: string;
  orderNumber?: string;
  tokenNumber?: string | number;
  orderType: 'dine-in' | 'takeaway' | 'delivery' | string;
  tableNumber?: string;
  cashierName?: string;
  serverName?: string;
  dateTime?: string | Date;
  customer?: {
    name?: string;
    phone?: string;
    address?: string;
  };
  items: PrintOrderItem[];
  subtotal: number;
  discountAmount?: number;
  discountPercentage?: number;
  taxAmount?: number;
  taxPercentage?: number;
  deliveryFee?: number;
  total: number;
  paidAmount?: number;
  changeAmount?: number;
  paymentMethod: 'cash' | 'card' | 'digital' | 'split' | string;
  fbrInvoiceNumber?: string;
  reprint?: boolean;
}

export interface ThermalKOTData {
  paperSize?: ThermalPaperSize;
  businessName?: string;
  kotNumber?: string | number;
  orderNumber: string;
  tokenNumber?: string | number;
  orderType: 'dine-in' | 'takeaway' | 'delivery' | string;
  tableNumber?: string;
  serverName?: string;
  dateTime?: string | Date;
  items: PrintOrderItem[];
  specialInstructions?: string;
  isReprint?: boolean;
}

export interface A4InvoiceData {
  business: PrintBusinessProfile;
  invoiceNumber: string;
  orderNumber?: string;
  orderType: string;
  tableNumber?: string;
  cashierName?: string;
  dateTime?: string | Date;
  dueDate?: string | Date;
  status?: 'PAID' | 'PENDING' | 'CANCELLED' | 'Refunded' | string;
  customer?: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    ntn?: string;
  };
  items: PrintOrderItem[];
  subtotal: number;
  discountAmount?: number;
  taxAmount?: number;
  deliveryFee?: number;
  total: number;
  paidAmount?: number;
  paymentMethod?: string;
  terms?: string;
}

/**
 * A4 Purchase Order, Goods Receipt Note (GRN), and Supplier Expense Voucher Interface
 */
export interface A4PurchaseVoucherItem {
  sku?: string;
  name: string;
  category?: string;
  unit: string;
  previousStock?: number;
  receivedQuantity: number;
  unitCost: number;
  lineTotal: number;
  notes?: string;
}

export interface A4PurchaseVoucherData {
  business: PrintBusinessProfile;
  voucherNumber: string;
  voucherType?: 'GOODS RECEIPT NOTE (GRN)' | 'PURCHASE ORDER' | 'SUPPLIER PAYMENT VOUCHER' | 'EXPENSE VOUCHER' | string;
  dateTime?: string | Date;
  status?: 'PAID' | 'PENDING' | 'CREDIT' | 'CANCELLED' | string;
  supplier: {
    name: string;
    contact?: string;
    category?: string;
    address?: string;
    email?: string;
    ntn?: string;
  };
  receiverName?: string;
  paymentMethod?: 'Cash' | 'Bank Transfer' | 'Supplier Credit' | 'Cheque' | string;
  items: A4PurchaseVoucherItem[];
  subtotal: number;
  taxAmount?: number;
  shippingFee?: number;
  discountAmount?: number;
  grandTotal: number;
  notes?: string;
  terms?: string;
}

export interface A4SalesReportData {
  business: PrintBusinessProfile;
  reportTitle?: string;
  dateRange: string;
  generatedAt?: string | Date;
  generatedBy?: string;
  summary: {
    totalRevenue: number;
    totalOrders: number;
    avgOrderValue: number;
    totalCash: number;
    totalCard: number;
    totalDigital: number;
    totalTax: number;
    totalDiscount: number;
    totalDeliveryFees?: number;
  };
  categorySales?: Array<{
    category: string;
    quantity: number;
    salesAmount: number;
    percentage: number;
  }>;
  recentInvoices?: Array<{
    invoiceNumber: string;
    dateTime: string;
    orderType: string;
    tableOrCustomer: string;
    paymentMethod: string;
    cashier: string;
    amount: number;
  }>;
}

export interface A4InventoryReportData {
  business: PrintBusinessProfile;
  reportTitle?: string;
  generatedAt?: string | Date;
  generatedBy?: string;
  items: Array<{
    sku: string;
    name: string;
    category: string;
    unit: string;
    currentStock: number;
    minStockLevel: number;
    costPerUnit: number;
    totalAssetValue: number;
    status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  }>;
  summary: {
    totalItems: number;
    totalAssetValue: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
}

export interface A4ZReportData {
  business: PrintBusinessProfile;
  shiftNumber?: string | number;
  cashierName: string;
  terminalId?: string;
  shiftStartTime: string | Date;
  shiftEndTime: string | Date;
  openingFloat: number;
  cashSales: number;
  cardSales: number;
  digitalSales: number;
  grossSales: number;
  totalTax: number;
  totalDiscounts: number;
  netSales: number;
  cashInDrawerExpected: number;
  cashInDrawerActual?: number;
  cashDifference?: number;
  voidedOrdersCount?: number;
  voidedAmount?: number;
  totalBills: number;
  notes?: string;
}

/* -------------------------------------------------------------------------- */
/*                              FORMATTING HELPERS                            */
/* -------------------------------------------------------------------------- */

export function formatCurrency(amount: number = 0, currency: string = 'Rs.'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(dateInput?: string | Date): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return new Date().toLocaleString();
  return d.toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function escapeHtml(str: string = ''): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* -------------------------------------------------------------------------- */
/*                               CSS STYLESHEETS                              */
/* -------------------------------------------------------------------------- */

const BASE_RESET_CSS = `
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    background-color: #ffffff;
    color: #000000;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Courier New", monospace, sans-serif;
    line-height: 1.25;
  }
`;

function getThermalCss(size: ThermalPaperSize): string {
  const is58mm = size === '58mm';
  const widthMm = is58mm ? '58mm' : '80mm';
  const printableWidth = is58mm ? '48mm' : '72mm';
  const fontSizeBase = is58mm ? '10px' : '12px';
  const fontSizeHeader = is58mm ? '14px' : '18px';
  const fontSizeSub = is58mm ? '9px' : '11px';

  return `
    ${BASE_RESET_CSS}
    @page {
      size: ${widthMm} auto;
      margin: 0mm;
    }
    body {
      width: ${printableWidth};
      margin: 0 auto;
      padding: ${is58mm ? '1.5mm 1mm 8mm 1mm' : '3mm 2mm 10mm 2mm'};
      font-size: ${fontSizeBase};
      font-family: 'Courier New', Courier, monospace, sans-serif;
      font-weight: 500;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .font-bold { font-weight: 700; }
    .uppercase { text-transform: uppercase; }

    /* Header */
    .brand-title {
      font-size: ${fontSizeHeader};
      font-weight: 900;
      letter-spacing: 0.5px;
      line-height: 1.1;
      margin-bottom: 2px;
    }
    .brand-tagline {
      font-size: ${fontSizeSub};
      margin-bottom: 3px;
    }
    .brand-info {
      font-size: ${fontSizeSub};
      line-height: 1.2;
    }
    .brand-logo {
      max-height: ${is58mm ? '34px' : '46px'};
      max-width: ${is58mm ? '34mm' : '52mm'};
      object-fit: contain;
      margin: 0 auto 2px;
      display: block;
    }

    /* Dividers */
    .dashed-line {
      border-top: 1px dashed #000;
      margin: 4px 0;
      width: 100%;
    }
    .double-line {
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      height: 3px;
      margin: 4px 0;
    }
    .solid-line {
      border-top: 1px solid #000;
      margin: 4px 0;
    }

    /* Badges / Banners */
    .order-banner {
      background: #000;
      color: #fff;
      padding: 3px;
      margin: 4px 0;
      font-weight: 800;
      font-size: ${is58mm ? '11px' : '14px'};
      text-align: center;
      border-radius: 2px;
    }
    .reprint-badge {
      display: inline-block;
      border: 1px solid #000;
      padding: 1px 4px;
      font-size: ${fontSizeSub};
      font-weight: bold;
      margin-bottom: 3px;
    }

    /* Key-Value Meta Grid */
    .meta-row {
      display: flex;
      justify-content: space-between;
      font-size: ${fontSizeSub};
      margin-bottom: 2px;
    }

    /* Items Table */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 4px 0;
    }
    .items-table th {
      font-size: ${fontSizeSub};
      font-weight: 700;
      text-transform: uppercase;
      padding-bottom: 2px;
      border-bottom: 1px dashed #000;
    }
    .items-table td {
      padding: 2px 0;
      vertical-align: top;
      font-size: ${fontSizeBase};
    }
    .item-title {
      font-weight: 700;
    }
    .item-subtext {
      font-size: ${is58mm ? '8.5px' : '10px'};
      color: #111;
      padding-left: 6px;
      line-height: 1.15;
    }

    /* Totals Box */
    .totals-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 2px;
    }
    .totals-table td {
      padding: 1.5px 0;
      font-size: ${fontSizeBase};
    }
    .grand-total-row td {
      font-size: ${is58mm ? '13px' : '16px'};
      font-weight: 900;
      padding: 4px 0;
    }

    /* KOT Specifics */
    .kot-token-huge {
      font-size: ${is58mm ? '20px' : '26px'};
      font-weight: 900;
      border: 2px solid #000;
      padding: 2px 6px;
      margin: 4px auto;
      text-align: center;
      display: inline-block;
    }
    .kot-qty {
      font-size: ${is58mm ? '14px' : '16px'};
      font-weight: 900;
      width: 28px;
    }
    .kot-item-name {
      font-size: ${is58mm ? '12px' : '14px'};
      font-weight: 800;
    }

    /* Footer / Feed Cut */
    .receipt-footer {
      text-align: center;
      font-size: ${fontSizeSub};
      margin-top: 8px;
      line-height: 1.3;
    }
    .paper-cut-space {
      height: 25px;
    }
  `;
}

function getA4Css(): string {
  return `
    ${BASE_RESET_CSS}
    @page {
      size: A4 portrait;
      margin: 12mm 15mm;
    }
    body {
      font-size: 10pt;
      color: #1e293b;
      font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.4;
    }

    /* Header Bar */
    .a4-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand-name {
      font-size: 19pt;
      font-weight: 900;
      color: #0f172a;
      letter-spacing: -0.5px;
      text-transform: uppercase;
    }
    .brand-tagline {
      font-size: 9pt;
      font-weight: 700;
      color: #f36b2b;
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }
    .brand-meta {
      font-size: 8.5pt;
      color: #475569;
      margin-top: 2px;
    }
    .doc-type-title {
      font-size: 16pt;
      font-weight: 900;
      color: #173b35;
      text-align: right;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .doc-badge {
      display: inline-block;
      padding: 3px 10px;
      font-size: 8.5pt;
      font-weight: 800;
      border-radius: 4px;
      margin-top: 4px;
      text-align: right;
      text-transform: uppercase;
    }
    .badge-paid { background: #dcfce7; color: #15803d; border: 1px solid #86efac; }
    .badge-pending { background: #fef9c3; color: #a16207; border: 1px solid #fde047; }
    .badge-cancelled { background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; }

    /* Metadata Info Cards */
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 16px;
      font-size: 9pt;
    }
    .info-block h4 {
      font-size: 8pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 2px;
    }
    .info-block p {
      margin-bottom: 2px;
      color: #0f172a;
    }

    /* KPI Summary Cards */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
    }
    .kpi-title {
      font-size: 7.5pt;
      text-transform: uppercase;
      color: #64748b;
      font-weight: 800;
    }
    .kpi-value {
      font-size: 12pt;
      font-weight: 900;
      color: #0f172a;
      margin-top: 2px;
    }

    /* Tables */
    .a4-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-size: 9pt;
    }
    .a4-table th {
      background: #173b35;
      color: #ffffff;
      font-weight: 800;
      text-align: left;
      padding: 7px 10px;
      text-transform: uppercase;
      font-size: 8pt;
      letter-spacing: 0.4px;
    }
    .a4-table td {
      padding: 6px 10px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    .a4-table tr:nth-child(even) td {
      background-color: #fafbfc;
    }
    .text-right { text-align: right; }
    .text-center { text-align: center; }

    /* Summary / Totals Alignment */
    .bottom-layout {
      display: flex;
      justify-content: space-between;
      gap: 24px;
      margin-top: 10px;
    }
    .notes-box {
      flex: 1;
      font-size: 8.5pt;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
      line-height: 1.35;
    }
    .totals-box {
      width: 290px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
      font-size: 9pt;
      color: #334155;
    }
    .grand-total {
      border-top: 2px solid #0f172a;
      border-bottom: 2px solid #0f172a;
      margin-top: 4px;
      padding: 6px 0;
      font-size: 11.5pt;
      font-weight: 900;
      color: #0f172a;
    }

    /* Signature & Footer */
    .signature-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: 40px;
      padding-top: 10px;
      text-align: center;
    }
    .signature-line {
      border-top: 1px solid #94a3b8;
      font-size: 8pt;
      font-weight: 700;
      color: #475569;
      padding-top: 4px;
      text-transform: uppercase;
    }
    .a4-footer {
      margin-top: 24px;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
      font-size: 7.5pt;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
    }
  `;
}

/* -------------------------------------------------------------------------- */
/*                          HTML GENERATOR: THERMAL RECEIPT                   */
/* -------------------------------------------------------------------------- */

export function generateThermalReceiptHtml(data: ThermalReceiptData): string {
  const size = data.paperSize || '80mm';
  const curr = data.business.currency || 'Rs.';

  const itemsHtml = data.items
    .map((item) => {
      let subDetails = '';
      if (item.variant) {
        subDetails += `<div class="item-subtext">&#8226; Variant: ${escapeHtml(item.variant)}</div>`;
      }
      if (item.selectedFlavors && item.selectedFlavors.length > 0) {
        subDetails += `<div class="item-subtext">&#8226; Flavors: ${escapeHtml(item.selectedFlavors.join(', '))}</div>`;
      }
      if (item.extras && item.extras.length > 0) {
        const extrasStr = item.extras.map((e) => `${e.name} (+${formatCurrency(e.price, curr)})`).join(', ');
        subDetails += `<div class="item-subtext">&#8226; Extras: ${escapeHtml(extrasStr)}</div>`;
      }
      if (item.kitchenNotes) {
        subDetails += `<div class="item-subtext font-bold">&#8226; Note: ${escapeHtml(item.kitchenNotes)}</div>`;
      }

      return `
        <tr>
          <td style="width: 14%;" class="font-bold">${item.quantity}x</td>
          <td style="width: 54%;">
            <div class="item-title">${escapeHtml(item.name)}</div>
            ${subDetails}
          </td>
          <td style="width: 32%;" class="text-right font-bold">${formatCurrency(item.totalPrice, curr)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Receipt - ${escapeHtml(data.invoiceNumber)}</title>
      <style>${getThermalCss(size)}</style>
    </head>
    <body>
      <div class="text-center">
        ${data.reprint ? '<div class="reprint-badge">*** DUPLICATE REPRINT ***</div>' : ''}
        ${data.business.logoUrl ? `<img src="${escapeHtml(data.business.logoUrl)}" alt="logo" class="brand-logo" />` : ''}
        <div class="brand-title">${escapeHtml(data.business.name || 'PHOENIX RESTRO POS')}</div>
        ${data.business.tagline ? `<div class="brand-tagline">${escapeHtml(data.business.tagline)}</div>` : ''}
        ${[
          data.business.address,
          data.business.phone ? `Tel: ${data.business.phone}` : '',
          data.business.taxNumber ? `NTN: ${data.business.taxNumber}` : '',
          data.business.fbrPosId ? `FBR: ${data.business.fbrPosId}` : '',
        ].filter(Boolean).map((line) => `<div class="brand-info">${escapeHtml(line)}</div>`).join('')}
      </div>

      <div class="dashed-line"></div>

      <div class="order-banner uppercase">
        ${data.orderType} ${data.tableNumber ? `&#8226; Table: ${data.tableNumber}` : ''}
        ${data.tokenNumber ? `&#8226; Token #${data.tokenNumber}` : ''}
      </div>

      <div class="meta-row">
        <span>Invoice #: <strong>${escapeHtml(data.invoiceNumber)}</strong></span>
        <span>Date: ${formatDateTime(data.dateTime)}</span>
      </div>

      ${data.orderNumber ? `
        <div class="meta-row">
          <span>Order Ref: ${escapeHtml(data.orderNumber)}</span>
          <span>Cashier: ${escapeHtml(data.cashierName || 'Staff')}</span>
        </div>
      ` : ''}

      ${data.customer && (data.customer.name || data.customer.phone || data.customer.address) ? `
        <div class="dashed-line"></div>
        <div class="brand-info">
          ${data.customer.name ? `<div><strong>Customer:</strong> ${escapeHtml(data.customer.name)}</div>` : ''}
          ${data.customer.phone ? `<div><strong>Phone:</strong> ${escapeHtml(data.customer.phone)}</div>` : ''}
          ${data.customer.address ? `<div><strong>Address:</strong> ${escapeHtml(data.customer.address)}</div>` : ''}
        </div>
      ` : ''}

      <div class="dashed-line"></div>

      <table class="items-table">
        <thead>
          <tr>
            <th class="text-left" style="width: 14%;">Qty</th>
            <th class="text-left" style="width: 54%;">Item</th>
            <th class="text-right" style="width: 32%;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div class="dashed-line"></div>

      <table class="totals-table">
        <tr>
          <td>Subtotal:</td>
          <td class="text-right">${formatCurrency(data.subtotal, curr)}</td>
        </tr>
        ${data.discountAmount && data.discountAmount > 0 ? `
          <tr>
            <td>Discount ${data.discountPercentage ? `(${data.discountPercentage}%)` : ''}:</td>
            <td class="text-right">-${formatCurrency(data.discountAmount, curr)}</td>
          </tr>
        ` : ''}
        ${data.taxAmount && data.taxAmount > 0 ? `
          <tr>
            <td>Tax / GST ${data.taxPercentage ? `(${data.taxPercentage}%)` : ''}:</td>
            <td class="text-right">+${formatCurrency(data.taxAmount, curr)}</td>
          </tr>
        ` : ''}
        ${data.deliveryFee && data.deliveryFee > 0 ? `
          <tr>
            <td>Delivery Fee:</td>
            <td class="text-right">+${formatCurrency(data.deliveryFee, curr)}</td>
          </tr>
        ` : ''}
        <tr class="grand-total-row">
          <td>NET TOTAL:</td>
          <td class="text-right">${formatCurrency(data.total, curr)}</td>
        </tr>
      </table>

      <div class="double-line"></div>

      <div class="meta-row">
        <span>Payment Method:</span>
        <span class="font-bold uppercase">${escapeHtml(data.paymentMethod)}</span>
      </div>
      ${data.paidAmount !== undefined && data.paidAmount > 0 ? `
        <div class="meta-row">
          <span>Tendered / Paid:</span>
          <span>${formatCurrency(data.paidAmount, curr)}</span>
        </div>
      ` : ''}
      ${data.changeAmount !== undefined && data.changeAmount > 0 ? `
        <div class="meta-row font-bold">
          <span>Change Returned:</span>
          <span>${formatCurrency(data.changeAmount, curr)}</span>
        </div>
      ` : ''}

      ${data.fbrInvoiceNumber ? `
        <div class="dashed-line"></div>
        <div class="text-center font-bold" style="font-size: 10px;">
          FBR Invoice #: ${escapeHtml(data.fbrInvoiceNumber)}
        </div>
      ` : ''}

      <div class="receipt-footer">
        <div>${escapeHtml(data.business.receiptFooterMessage || 'Thank you for your order! Please visit again.')}</div>
        <div style="font-size: 8px; margin-top: 4px; opacity: 0.8;">Powered by Phoenix Restro POS LAN</div>
      </div>

      <div class="paper-cut-space"></div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*                               HTML GENERATOR: KOT                          */
/* -------------------------------------------------------------------------- */

export function generateThermalKOTHtml(data: ThermalKOTData): string {
  const size = data.paperSize || '80mm';

  const itemsHtml = data.items
    .map((item) => {
      let subDetails = '';
      if (item.variant) {
        subDetails += `<div class="item-subtext">&#8226; Size/Var: <strong>${escapeHtml(item.variant)}</strong></div>`;
      }
      if (item.selectedFlavors && item.selectedFlavors.length > 0) {
        subDetails += `<div class="item-subtext">&#8226; Flavors: <strong>${escapeHtml(item.selectedFlavors.join(', '))}</strong></div>`;
      }
      if (item.extras && item.extras.length > 0) {
        subDetails += `<div class="item-subtext">&#8226; Extras: ${escapeHtml(item.extras.map((e) => e.name).join(', '))}</div>`;
      }
      if (item.kitchenNotes) {
        subDetails += `<div class="item-subtext" style="font-weight:900; background:#000; color:#fff; padding:1px 3px; margin-top:2px;">*** NOTE: ${escapeHtml(item.kitchenNotes)} ***</div>`;
      }

      return `
        <tr>
          <td class="kot-qty text-center">[ ${item.quantity} ]</td>
          <td class="kot-item-name">
            ${escapeHtml(item.name)}
            ${subDetails}
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>KOT - ${escapeHtml(data.orderNumber)}</title>
      <style>${getThermalCss(size)}</style>
    </head>
    <body>
      <div class="text-center">
        ${data.isReprint ? '<div class="reprint-badge">*** KOT REPRINT / DUPLICATE ***</div>' : ''}
        <div class="brand-title">KITCHEN ORDER TICKET</div>
        ${data.businessName ? `<div class="brand-info">${escapeHtml(data.businessName)}</div>` : ''}
      </div>

      <div class="text-center">
        <div class="kot-token-huge">
          ${data.tableNumber ? `TABLE #${escapeHtml(data.tableNumber)}` : `TOKEN #${data.tokenNumber || '---'}`}
        </div>
      </div>

      <div class="order-banner uppercase">
        TYPE: ${escapeHtml(data.orderType)}
      </div>

      <div class="meta-row">
        <span>Order #: <strong>${escapeHtml(data.orderNumber)}</strong></span>
        <span>${formatDateTime(data.dateTime)}</span>
      </div>

      ${data.serverName ? `
        <div class="meta-row">
          <span>Server / Waiter:</span>
          <span>${escapeHtml(data.serverName)}</span>
        </div>
      ` : ''}

      <div class="double-line"></div>

      <table class="items-table" style="margin-top: 4px;">
        <thead>
          <tr>
            <th class="text-center" style="width: 25%;">QTY</th>
            <th class="text-left" style="width: 75%;">ITEM / PREPARATION</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      ${data.specialInstructions ? `
        <div class="solid-line"></div>
        <div style="font-size: 11px; padding: 4px 0;">
          <strong>Order Instructions:</strong><br>
          ${escapeHtml(data.specialInstructions)}
        </div>
      ` : ''}

      <div class="double-line"></div>
      <div class="text-center font-bold" style="font-size: 10px; margin-top: 4px;">
        --- END OF KITCHEN TICKET ---
      </div>
      <div class="paper-cut-space"></div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*                          HTML GENERATOR: A4 TAX INVOICE                    */
/* -------------------------------------------------------------------------- */

export function generateA4InvoiceHtml(data: A4InvoiceData): string {
  const curr = data.business.currency || 'Rs.';
  const isPaid = data.status !== 'PENDING' && data.status !== 'CANCELLED' && data.status !== 'Refunded';

  const rowsHtml = data.items
    .map((item, idx) => {
      const imgThumb = item.image
        ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" style="height:36px;width:36px;object-fit:cover;border-radius:4px;border:1px solid #e2e8f0;vertical-align:middle;margin-right:8px;" />`
        : '';
      let desc = `${imgThumb}${escapeHtml(item.name)}`;
      if (item.variant) desc += ` &bull; <em>Size: ${escapeHtml(item.variant)}</em>`;
      if (item.selectedFlavors?.length) desc += `<br><small>Flavors: ${escapeHtml(item.selectedFlavors.join(', '))}</small>`;
      if (item.extras?.length) desc += `<br><small>Extras: ${escapeHtml(item.extras.map((e) => e.name).join(', '))}</small>`;
      if (item.kitchenNotes) desc += `<br><small><strong>Notes:</strong> ${escapeHtml(item.kitchenNotes)}</small>`;

      return `
        <tr>
          <td class="text-center" style="width: 5%;">${idx + 1}</td>
          <td style="width: 45%;">${desc}</td>
          <td class="text-center" style="width: 15%;">${escapeHtml(item.category || 'General')}</td>
          <td class="text-right" style="width: 15%;">${formatCurrency(item.unitPrice, curr)}</td>
          <td class="text-center" style="width: 8%;">${item.quantity}</td>
          <td class="text-right" style="width: 12%;">${formatCurrency(item.totalPrice, curr)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Invoice - ${escapeHtml(data.invoiceNumber)}</title>
      <style>${getA4Css()}</style>
    </head>
    <body>
      <div class="a4-header">
        <div style="display:flex;align-items:flex-start;gap:12px;">
          ${data.business.logoUrl ? `<img src="${escapeHtml(data.business.logoUrl)}" alt="logo" style="height:54px;width:54px;object-fit:contain;border:1px solid #e2e8f0;border-radius:6px;padding:2px;background:#fff;" />` : ''}
          <div style="flex:1;">
            <div class="brand-name">${escapeHtml(data.business.name || 'Phoenix Restro POS')}</div>
            <div class="brand-tagline">${escapeHtml(data.business.tagline || 'Restaurant POS')}</div>
            <div class="brand-meta">${escapeHtml(data.business.address || '')}</div>
            <div class="brand-meta">Phone: ${escapeHtml(data.business.phone || '')} &bull; Email: ${escapeHtml(data.business.email || '')}</div>
            ${data.business.taxNumber ? `<div class="brand-meta"><strong>NTN / Tax ID:</strong> ${escapeHtml(data.business.taxNumber)}</div>` : ''}
          </div>
        </div>
        <div>
          <div class="doc-type-title">TAX INVOICE</div>
          <div class="text-right">
            <span class="doc-badge ${isPaid ? 'badge-paid' : data.status === 'Refunded' ? 'badge-cancelled' : 'badge-pending'}">
              ${escapeHtml(data.status || 'PAID')}
            </span>
          </div>
        </div>
      </div>

      <div class="info-grid">
        <div class="info-block">
          <h4>Billed To / Customer Details</h4>
          <p><strong>Name:</strong> ${escapeHtml(data.customer?.name || 'Walk-in Customer')}</p>
          <p><strong>Phone:</strong> ${escapeHtml(data.customer?.phone || 'N/A')}</p>
          ${data.customer?.address ? `<p><strong>Address:</strong> ${escapeHtml(data.customer.address)}</p>` : ''}
          ${data.customer?.ntn ? `<p><strong>Customer NTN:</strong> ${escapeHtml(data.customer.ntn)}</p>` : ''}
        </div>
        <div class="info-block">
          <h4>Invoice &amp; Order Details</h4>
          <p><strong>Invoice Number:</strong> ${escapeHtml(data.invoiceNumber)}</p>
          <p><strong>Date &amp; Time:</strong> ${formatDateTime(data.dateTime)}</p>
          <p><strong>Order Type:</strong> <span style="text-transform: capitalize;">${escapeHtml(data.orderType)}</span> ${data.tableNumber ? `(Table #${data.tableNumber})` : ''}</p>
          <p><strong>Payment Method:</strong> <span style="text-transform: uppercase;">${escapeHtml(data.paymentMethod || 'Cash')}</span></p>
        </div>
      </div>

      <table class="a4-table">
        <thead>
          <tr>
            <th class="text-center">#</th>
            <th>Item Description</th>
            <th class="text-center">Category</th>
            <th class="text-right">Unit Price</th>
            <th class="text-center">Qty</th>
            <th class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="bottom-layout">
        <div class="notes-box">
          <strong>Terms &amp; Conditions:</strong><br>
          ${escapeHtml(data.terms || '1. All food sales are final. Please retain this tax invoice for your records.\n2. For any feedback or inquiries, contact restaurant support.\n3. This is a computer-generated tax invoice.')}
        </div>
        <div class="totals-box">
          <div class="totals-row">
            <span>Subtotal:</span>
            <span>${formatCurrency(data.subtotal, curr)}</span>
          </div>
          ${data.discountAmount ? `
            <div class="totals-row">
              <span>Discount:</span>
              <span>-${formatCurrency(data.discountAmount, curr)}</span>
            </div>
          ` : ''}
          ${data.taxAmount ? `
            <div class="totals-row">
              <span>Tax / GST:</span>
              <span>+${formatCurrency(data.taxAmount, curr)}</span>
            </div>
          ` : ''}
          ${data.deliveryFee ? `
            <div class="totals-row">
              <span>Delivery Fee:</span>
              <span>+${formatCurrency(data.deliveryFee, curr)}</span>
            </div>
          ` : ''}
          <div class="totals-row grand-total">
            <span>Total Payable:</span>
            <span>${formatCurrency(data.total, curr)}</span>
          </div>
        </div>
      </div>

      <div class="signature-grid">
        <div class="signature-line">Customer Signature</div>
        <div class="signature-line"></div>
        <div class="signature-line">Authorized Cashier / Manager</div>
      </div>

      <div class="a4-footer">
        <span>Phoenix Restro POS &bull; Enterprise LAN Edition</span>
        <span>Page 1 of 1</span>
      </div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*            HTML GENERATOR: A4 PURCHASE ORDER & GOODS RECEIPT VOUCHER       */
/* -------------------------------------------------------------------------- */

export function generateA4PurchaseVoucherHtml(data: A4PurchaseVoucherData): string {
  const curr = data.business.currency || 'Rs.';
  const isPaid = data.status === 'PAID';
  const vType = data.voucherType || 'GOODS RECEIPT NOTE (GRN)';

  const itemRows = data.items
    .map((item, idx) => {
      const prevStockText = item.previousStock !== undefined ? `${item.previousStock} ${item.unit}` : '—';
      const newStockVal = (item.previousStock || 0) + item.receivedQuantity;
      const newStockText = `${newStockVal} ${item.unit}`;

      return `
        <tr>
          <td class="text-center" style="width: 4%;">${idx + 1}</td>
          <td style="width: 32%;">
            <strong>${escapeHtml(item.name)}</strong>
            ${item.sku ? `<br><small style="color: #64748b;">SKU: ${escapeHtml(item.sku)}</small>` : ''}
          </td>
          <td class="text-center" style="width: 14%;">${escapeHtml(item.category || 'Ingredients')}</td>
          <td class="text-center" style="width: 12%; color: #64748b;">${prevStockText}</td>
          <td class="text-center" style="width: 14%; font-weight: 800; color: #15803d;">
            +${item.receivedQuantity} ${escapeHtml(item.unit)}
            <br><small style="font-weight: 600; color: #0f172a;">(New: ${newStockText})</small>
          </td>
          <td class="text-right" style="width: 12%;">${formatCurrency(item.unitCost, curr)}</td>
          <td class="text-right" style="width: 12%; font-weight: 800;">${formatCurrency(item.lineTotal, curr)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(vType)} - ${escapeHtml(data.voucherNumber)}</title>
      <style>${getA4Css()}</style>
    </head>
    <body>
      <div class="a4-header">
        <div>
          <div class="brand-name">${escapeHtml(data.business.name || 'Phoenix Restro POS')}</div>
          <div class="brand-tagline">${escapeHtml(data.business.tagline || 'Restaurant POS')}</div>
          <div class="brand-meta">${escapeHtml(data.business.address || '')}</div>
          <div class="brand-meta">Tel: ${escapeHtml(data.business.phone || '')} &bull; Email: ${escapeHtml(data.business.email || '')}</div>
          ${data.business.taxNumber ? `<div class="brand-meta"><strong>NTN / STRN:</strong> ${escapeHtml(data.business.taxNumber)}</div>` : ''}
        </div>
        <div>
          <div class="doc-type-title">${escapeHtml(vType)}</div>
          <div class="text-right">
            <span class="doc-badge ${isPaid ? 'badge-paid' : 'badge-pending'}">
              ${escapeHtml(data.status || 'PAID')}
            </span>
          </div>
          <div class="brand-meta text-right" style="margin-top: 4px;">
            <strong>Ref #:</strong> ${escapeHtml(data.voucherNumber)}
          </div>
          <div class="brand-meta text-right">
            <strong>Date:</strong> ${formatDateTime(data.dateTime)}
          </div>
        </div>
      </div>

      <div class="info-grid">
        <div class="info-block">
          <h4>Supplier / Vendor Information</h4>
          <p><strong>Supplier Name:</strong> ${escapeHtml(data.supplier.name)}</p>
          <p><strong>Contact Phone:</strong> ${escapeHtml(data.supplier.contact || '+92 300 1234567 • Supply Hub')}</p>
          <p><strong>Category:</strong> ${escapeHtml(data.supplier.category || 'General Distributor')}</p>
          ${data.supplier.address ? `<p><strong>Address:</strong> ${escapeHtml(data.supplier.address)}</p>` : ''}
          ${data.supplier.ntn ? `<p><strong>Supplier NTN:</strong> ${escapeHtml(data.supplier.ntn)}</p>` : ''}
        </div>
        <div class="info-block">
          <h4>Stock Inward &amp; Settlement Details</h4>
          <p><strong>Inward Destination:</strong> Central Kitchen &amp; Store Ledger</p>
          <p><strong>Received / Recorded By:</strong> ${escapeHtml(data.receiverName || 'Store Incharge / Admin')}</p>
          <p><strong>Payment Mode:</strong> ${escapeHtml(data.paymentMethod || 'Cash Float')}</p>
          <p><strong>Inventory Auto-Sync:</strong> <span style="color:#15803d; font-weight:800;">CONFIRMED (STOCK UPDATED)</span></p>
        </div>
      </div>

      <table class="a4-table">
        <thead>
          <tr>
            <th class="text-center">#</th>
            <th>Raw Ingredient / Supply Item</th>
            <th class="text-center">Category</th>
            <th class="text-center">Prev Stock</th>
            <th class="text-center">Received Qty</th>
            <th class="text-right">Unit Rate</th>
            <th class="text-right">Line Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
      </table>

      <div class="bottom-layout">
        <div class="notes-box">
          <strong>Store Inward Notes &amp; Terms:</strong><br>
          ${escapeHtml(data.notes || '1. All received ingredients have passed freshness, weight, and packaging quality standards.\n2. Quantities have been immediately added to live inventory and cost balances updated.\n3. Keep this Goods Receipt Note (GRN) for financial and supplier reconciliation audits.')}
        </div>
        <div class="totals-box">
          <div class="totals-row">
            <span>Items Subtotal:</span>
            <span>${formatCurrency(data.subtotal, curr)}</span>
          </div>
          ${data.taxAmount ? `
            <div class="totals-row">
              <span>Freight / Tax:</span>
              <span>+${formatCurrency(data.taxAmount, curr)}</span>
            </div>
          ` : ''}
          ${data.discountAmount ? `
            <div class="totals-row">
              <span>Supplier Rebate:</span>
              <span>-${formatCurrency(data.discountAmount, curr)}</span>
            </div>
          ` : ''}
          <div class="totals-row grand-total">
            <span>Total Inward Cost:</span>
            <span style="color: #f36b2b;">${formatCurrency(data.grandTotal, curr)}</span>
          </div>
        </div>
      </div>

      <div class="signature-grid">
        <div class="signature-line">Received By (Store Incharge)</div>
        <div class="signature-line">Quality Check (Head Chef)</div>
        <div class="signature-line">Supplier / Driver Stamp</div>
      </div>

      <div class="a4-footer">
        <span>Phoenix Restro POS &bull; Inward Stock &amp; Purchasing Module</span>
        <span>Generated on ${formatDateTime(data.dateTime)}</span>
      </div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*                          HTML GENERATOR: A4 SALES REPORT                   */
/* -------------------------------------------------------------------------- */

export function generateA4SalesReportHtml(data: A4SalesReportData): string {
  const curr = data.business.currency || 'Rs.';

  const categoryRows = (data.categorySales || [])
    .map(
      (cat) => `
      <tr>
        <td><strong>${escapeHtml(cat.category)}</strong></td>
        <td class="text-center">${cat.quantity}</td>
        <td class="text-right">${formatCurrency(cat.salesAmount, curr)}</td>
        <td class="text-right">${cat.percentage.toFixed(1)}%</td>
      </tr>
    `
    )
    .join('');

  const invoiceRows = (data.recentInvoices || [])
    .map(
      (inv) => `
      <tr>
        <td><strong>${escapeHtml(inv.invoiceNumber)}</strong></td>
        <td>${escapeHtml(inv.dateTime)}</td>
        <td style="text-transform: capitalize;">${escapeHtml(inv.orderType)}</td>
        <td>${escapeHtml(inv.tableOrCustomer)}</td>
        <td class="text-center uppercase">${escapeHtml(inv.paymentMethod)}</td>
        <td>${escapeHtml(inv.cashier)}</td>
        <td class="text-right font-bold">${formatCurrency(inv.amount, curr)}</td>
      </tr>
    `
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(data.reportTitle || 'Daily Sales Report')}</title>
      <style>${getA4Css()}</style>
    </head>
    <body>
      <div class="a4-header">
        <div>
          <div class="brand-name">${escapeHtml(data.business.name || 'Phoenix Restro POS')}</div>
          <div class="brand-meta">${escapeHtml(data.business.address || '')}</div>
          <div class="brand-meta">Period: <strong>${escapeHtml(data.dateRange)}</strong></div>
        </div>
        <div>
          <div class="doc-type-title">SALES REPORT</div>
          <div class="brand-meta text-right">Generated: ${formatDateTime(data.generatedAt)}</div>
          <div class="brand-meta text-right">By: ${escapeHtml(data.generatedBy || 'Administrator')}</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-title">Gross Revenue</div>
          <div class="kpi-value">${formatCurrency(data.summary.totalRevenue, curr)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Total Orders</div>
          <div class="kpi-value">${data.summary.totalOrders}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Avg Order Value</div>
          <div class="kpi-value">${formatCurrency(data.summary.avgOrderValue, curr)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Tax Collected</div>
          <div class="kpi-value">${formatCurrency(data.summary.totalTax, curr)}</div>
        </div>
      </div>

      <div class="kpi-grid" style="grid-template-columns: repeat(3, 1fr);">
        <div class="kpi-card">
          <div class="kpi-title">Cash Collections</div>
          <div class="kpi-value">${formatCurrency(data.summary.totalCash, curr)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Card Collections</div>
          <div class="kpi-value">${formatCurrency(data.summary.totalCard, curr)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Digital / Online</div>
          <div class="kpi-value">${formatCurrency(data.summary.totalDigital, curr)}</div>
        </div>
      </div>

      ${data.categorySales && data.categorySales.length > 0 ? `
        <h3 style="font-size: 10pt; margin-bottom: 6px; text-transform: uppercase;">Sales Breakdown by Menu Category</h3>
        <table class="a4-table">
          <thead>
            <tr>
              <th>Category</th>
              <th class="text-center">Units Sold</th>
              <th class="text-right">Total Revenue</th>
              <th class="text-right">Share %</th>
            </tr>
          </thead>
          <tbody>
            ${categoryRows}
          </tbody>
        </table>
      ` : ''}

      ${data.recentInvoices && data.recentInvoices.length > 0 ? `
        <h3 style="font-size: 10pt; margin-top: 14px; margin-bottom: 6px; text-transform: uppercase;">Transactions Audit Log</h3>
        <table class="a4-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Date / Time</th>
              <th>Type</th>
              <th>Ref / Customer</th>
              <th class="text-center">Method</th>
              <th>Cashier</th>
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${invoiceRows}
          </tbody>
        </table>
      ` : ''}

      <div class="signature-grid">
        <div class="signature-line">Prepared By (Cashier)</div>
        <div class="signature-line"></div>
        <div class="signature-line">Verified By (Manager)</div>
      </div>

      <div class="a4-footer">
        <span>Phoenix Restro POS LAN System &bull; Financial Ledger</span>
        <span>Generated on ${formatDateTime(data.generatedAt)}</span>
      </div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*                      HTML GENERATOR: A4 INVENTORY REPORT                   */
/* -------------------------------------------------------------------------- */

export function generateA4InventoryReportHtml(data: A4InventoryReportData): string {
  const curr = data.business.currency || 'Rs.';

  const itemRows = data.items
    .map((item, idx) => {
      let badgeColor = '#15803d'; // Green
      if (item.status === 'Low Stock') badgeColor = '#b45309'; // Amber
      if (item.status === 'Out of Stock') badgeColor = '#b91c1c'; // Red

      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td><strong>${escapeHtml(item.sku)}</strong></td>
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(item.category)}</td>
          <td class="text-center">${item.currentStock.toFixed(2)} ${escapeHtml(item.unit)}</td>
          <td class="text-center">${item.minStockLevel.toFixed(2)} ${escapeHtml(item.unit)}</td>
          <td class="text-right">${formatCurrency(item.costPerUnit, curr)}</td>
          <td class="text-right"><strong>${formatCurrency(item.totalAssetValue, curr)}</strong></td>
          <td class="text-center" style="font-weight: 700; color: ${badgeColor};">${escapeHtml(item.status)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(data.reportTitle || 'Inventory Valuation Report')}</title>
      <style>${getA4Css()}</style>
    </head>
    <body>
      <div class="a4-header">
        <div>
          <div class="brand-name">${escapeHtml(data.business.name || 'Phoenix Restro POS')}</div>
          <div class="brand-meta">${escapeHtml(data.business.address || '')}</div>
          <div class="brand-meta">Department: Kitchen &amp; Raw Materials Stock</div>
        </div>
        <div>
          <div class="doc-type-title">STOCK VALUATION</div>
          <div class="brand-meta text-right">Generated: ${formatDateTime(data.generatedAt)}</div>
          <div class="brand-meta text-right">By: ${escapeHtml(data.generatedBy || 'Inventory Manager')}</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-title">Total Ingredients</div>
          <div class="kpi-value">${data.summary.totalItems}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Total Stock Valuation</div>
          <div class="kpi-value">${formatCurrency(data.summary.totalAssetValue, curr)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Low Stock Alerts</div>
          <div class="kpi-value" style="color: #b45309;">${data.summary.lowStockCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Out of Stock</div>
          <div class="kpi-value" style="color: #b91c1c;">${data.summary.outOfStockCount}</div>
        </div>
      </div>

      <table class="a4-table">
        <thead>
          <tr>
            <th class="text-center">#</th>
            <th>SKU</th>
            <th>Item Name</th>
            <th>Category</th>
            <th class="text-center">Current Stock</th>
            <th class="text-center">Par Level</th>
            <th class="text-right">Unit Cost</th>
            <th class="text-right">Asset Value</th>
            <th class="text-center">Status</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
      </table>

      <div class="signature-grid">
        <div class="signature-line">Store Incharge</div>
        <div class="signature-line"></div>
        <div class="signature-line">Operations Head</div>
      </div>

      <div class="a4-footer">
        <span>Phoenix Restro POS &bull; Inventory Ledger Report</span>
        <span>Generated on ${formatDateTime(data.generatedAt)}</span>
      </div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*                         HTML GENERATOR: A4 Z-REPORT (SHIFT)                */
/* -------------------------------------------------------------------------- */

export function generateA4ZReportHtml(data: A4ZReportData): string {
  const curr = data.business.currency || 'Rs.';

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Shift Z-Report - ${escapeHtml(String(data.shiftNumber || '1'))}</title>
      <style>${getA4Css()}</style>
    </head>
    <body>
      <div class="a4-header">
        <div>
          <div class="brand-name">${escapeHtml(data.business.name || 'Phoenix Restro POS')}</div>
          <div class="brand-meta">${escapeHtml(data.business.address || '')}</div>
          <div class="brand-meta">Cashier: <strong>${escapeHtml(data.cashierName)}</strong> ${data.terminalId ? `(Terminal: ${data.terminalId})` : ''}</div>
        </div>
        <div>
          <div class="doc-type-title">Z-REPORT (SHIFT CLOSE)</div>
          <div class="brand-meta text-right">Shift Start: ${formatDateTime(data.shiftStartTime)}</div>
          <div class="brand-meta text-right">Shift End: ${formatDateTime(data.shiftEndTime)}</div>
        </div>
      </div>

      <div class="info-grid">
        <div class="info-block">
          <h4>Shift Reconciliation Metrics</h4>
          <p><strong>Total Bills Processed:</strong> ${data.totalBills}</p>
          <p><strong>Opening Float / Cash:</strong> ${formatCurrency(data.openingFloat, curr)}</p>
          <p><strong>Gross Sales:</strong> ${formatCurrency(data.grossSales, curr)}</p>
          <p><strong>Discounts Given:</strong> -${formatCurrency(data.totalDiscounts, curr)}</p>
          <p><strong>Tax Collected:</strong> +${formatCurrency(data.totalTax, curr)}</p>
          <p><strong>Net Sales:</strong> <strong>${formatCurrency(data.netSales, curr)}</strong></p>
        </div>
        <div class="info-block">
          <h4>Payment Method Breakdown</h4>
          <p><strong>Cash Sales:</strong> ${formatCurrency(data.cashSales, curr)}</p>
          <p><strong>Credit/Debit Card Sales:</strong> ${formatCurrency(data.cardSales, curr)}</p>
          <p><strong>Digital Wallet / Online:</strong> ${formatCurrency(data.digitalSales, curr)}</p>
          <hr style="margin: 6px 0; border: 0; border-top: 1px dashed #cbd5e1;">
          <p><strong>Expected Cash in Drawer:</strong> ${formatCurrency(data.cashInDrawerExpected, curr)}</p>
          ${data.cashInDrawerActual !== undefined ? `
            <p><strong>Actual Cash Counted:</strong> ${formatCurrency(data.cashInDrawerActual, curr)}</p>
            <p style="color: ${(data.cashDifference || 0) < 0 ? '#b91c1c' : '#15803d'};">
              <strong>Variance / Discrepancy:</strong> ${formatCurrency(data.cashDifference || 0, curr)}
            </p>
          ` : ''}
        </div>
      </div>

      ${data.notes ? `
        <div class="notes-box" style="margin-bottom: 20px;">
          <strong>Manager Handover Notes:</strong><br>
          ${escapeHtml(data.notes)}
        </div>
      ` : ''}

      <div class="signature-grid">
        <div class="signature-line">Shift Cashier (${escapeHtml(data.cashierName)})</div>
        <div class="signature-line">Duty Manager Handover</div>
        <div class="signature-line">Accounts Department</div>
      </div>

      <div class="a4-footer">
        <span>Phoenix Restro POS &bull; Shift Z-Closing Audit Trail</span>
        <span>Generated on ${formatDateTime(new Date())}</span>
      </div>
    </body>
    </html>
  `;
}

/* -------------------------------------------------------------------------- */
/*                            CORE PRINT EXECUTION ENGINE                     */
/* -------------------------------------------------------------------------- */

const PRINT_FRAME_ID = '__phoenix_pos_print_iframe__';

/**
 * Universal print executor using an invisible iframe.
 * Avoids popup blockers and does not affect the React DOM state.
 */
export async function executePrint(
  htmlContent: string,
  title: string = 'Phoenix Print Job',
  autoCloseDelayMs: number = 800
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      // 1. Clean up any existing iframe
      const existingIframe = document.getElementById(PRINT_FRAME_ID);
      if (existingIframe && existingIframe.parentNode) {
        existingIframe.parentNode.removeChild(existingIframe);
      }

      // 2. Create invisible print iframe
      const iframe = document.createElement('iframe');
      iframe.id = PRINT_FRAME_ID;
      iframe.style.position = 'fixed';
      iframe.style.top = '-9999px';
      iframe.style.left = '-9999px';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';

      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) {
        throw new Error('Unable to access print frame document.');
      }

      iframeDoc.open();
      iframeDoc.write(htmlContent);
      iframeDoc.close();

      if (iframe.contentWindow) {
        iframe.contentWindow.document.title = title;
      }

      // 3. Trigger print once loaded
      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            resolve(true);
          } catch (err) {
            console.error('Print trigger error:', err);
            resolve(false);
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) {
                iframe.parentNode.removeChild(iframe);
              }
            }, autoCloseDelayMs);
          }
        }, 150);
      };

      // Fallback in case onload does not fire immediately
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          resolve(true);
        } catch {
          // Handled above
        }
      }, 350);
    } catch (error) {
      console.error('Fatal print execution error:', error);
      try {
        const win = window.open('', '_blank', 'width=800,height=900');
        if (win) {
          win.document.open();
          win.document.write(htmlContent);
          win.document.close();
          win.focus();
          setTimeout(() => {
            win.print();
            win.close();
          }, 250);
          resolve(true);
          return;
        }
      } catch (fallbackError) {
        console.error('Fallback print window failed:', fallbackError);
      }
      resolve(false);
    }
  });
}

/* -------------------------------------------------------------------------- */
/*                          PUBLIC EXPORTED PRINT TRIGGERS                    */
/* -------------------------------------------------------------------------- */

import { phoenixSync } from '../lib/sync'

/**
 * Resolve the configured thermal printer IP (Counter or Kitchen) from localStorage.
 * Falls back to the Phoenix sync server IP or 127.0.0.1.
 */
export function getPrinterIp(role: 'counter' | 'kitchen' = 'counter'): string {
  try {
    const roleKey = `phoenix_printer_${role}_ip`
    const roleIp = localStorage.getItem(roleKey)
    if (roleIp && roleIp.trim()) return roleIp.trim()
  } catch {
    /* ignore */
  }
  try {
    const serverIp = localStorage.getItem('phoenix_server_ip')
    if (serverIp && serverIp.trim()) {
      const clean = serverIp.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
      return clean.split(':')[0]
    }
  } catch {
    /* ignore */
  }
  return '127.0.0.1'
}

/**
 * Convert a thermal HTML string to plain text for raw ESC/POS output.
 */
function htmlToPlainText(html: string): string {
  try {
    const div = document.createElement('div')
    div.innerHTML = html
    // Convert <br> and block elements to newlines
    div.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
    const text = div.textContent || div.innerText || ''
    // Collapse excessive blank lines
    return text.replace(/\n{3,}/g, '\n\n').trim()
  } catch {
    return html.replace(/<[^>]*>/g, '')
  }
}

/**
 * Dual-mode thermal printer:
 *  1. Attempt direct network ESC/POS print to the printer IP (Port 9100)
 *     via the Phoenix sync backend (/api/print/raw).
 *  2. If that fails (offline / no printer), fall back to a hidden iframe
 *     with auto-spooled CSS @page styling for 80mm / 58mm paper widths.
 */
export async function dualPrintThermal(
  htmlContent: string,
  paperSize: ThermalPaperSize = '80mm',
  role: 'counter' | 'kitchen' = 'counter'
): Promise<{ printed: boolean; mode: 'escpos' | 'iframe' }> {
  // ── Attempt 1: Direct ESC/POS via the sync backend ────────────────────────
  try {
    const printerIp = getPrinterIp(role)
    const rawText = htmlToPlainText(htmlContent)
    const escposContent =
      `\x1B\x48\x01` + // initialize
      rawText +
      `\x1D\x56\x00` // cut paper
    const ok = await phoenixSync.printRawThermal(escposContent, printerIp, false, true)
    if (ok) {
      return { printed: true, mode: 'escpos' }
    }
  } catch (err) {
    console.warn('[Print] Direct ESC/POS attempt failed, falling back to iframe:', err)
  }

  // ── Attempt 2: Hidden iframe with @page CSS fallback ──────────────────────
  const widthPx = paperSize === '80mm' ? 280 : 180
  const pageStyle = `
    @page { size: ${paperSize}; margin: 6mm; }
    body { width: ${widthPx}px; font-family: 'Courier New', monospace; font-size: 12px; color: #000; margin: 0; }
  `
  const wrappedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${pageStyle}</style></head><body>${htmlContent}</body></html>`
  const ok = await executePrint(wrappedHtml, `Thermal_${paperSize}_${role}`)
  return { printed: ok, mode: 'iframe' }
}

/**
 * Print 80mm or 58mm Thermal Customer Receipt (dual-mode)
 */
export async function printThermalReceipt(data: ThermalReceiptData): Promise<boolean> {
  const html = generateThermalReceiptHtml(data);
  const { printed } = await dualPrintThermal(html, data.paperSize || '80mm', 'counter');
  return printed;
}

/**
 * Print 80mm or 58mm Kitchen Order Ticket (KOT) (dual-mode)
 */
export async function printThermalKOT(data: ThermalKOTData): Promise<boolean> {
  const html = generateThermalKOTHtml(data);
  const { printed } = await dualPrintThermal(html, data.paperSize || '80mm', 'kitchen');
  return printed;
}

/**
 * Print A4 Corporate Tax Invoice
 */
export async function printA4Invoice(data: A4InvoiceData): Promise<boolean> {
  const html = generateA4InvoiceHtml(data);
  return executePrint(html, `Invoice_${data.invoiceNumber || 'Document'}`);
}

/**
 * Print A4 Purchase Order / Goods Receipt Note (GRN) / Expense Voucher
 */
export async function printA4PurchaseVoucher(data: A4PurchaseVoucherData): Promise<boolean> {
  const html = generateA4PurchaseVoucherHtml(data);
  return executePrint(html, `Voucher_${data.voucherNumber || 'Document'}`);
}

/**
 * Print A4 Daily Sales Report
 */
export async function printA4SalesReport(data: A4SalesReportData): Promise<boolean> {
  const html = generateA4SalesReportHtml(data);
  return executePrint(html, `Sales_Report_${data.dateRange.replace(/[\s/:]+/g, '_')}`);
}

/**
 * Print A4 Master Inventory Stock Ledger Report
 */
export async function printA4InventoryReport(data: A4InventoryReportData): Promise<boolean> {
  const html = generateA4InventoryReportHtml(data);
  return executePrint(html, `Inventory_Valuation_Report`);
}

/**
 * Print A4 Shift Z-Report
 */
export async function printA4ZReport(data: A4ZReportData): Promise<boolean> {
  const html = generateA4ZReportHtml(data);
  return executePrint(html, `Shift_Z_Report_${data.shiftNumber || '1'}`);
}