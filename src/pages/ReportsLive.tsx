import React, { useMemo, useState, useEffect, useCallback } from 'react'
import {
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CircleDollarSign,
  CreditCard,
  DollarSign,
  Download,
  Layers,
  PackageOpen,
  Printer,
  Receipt,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  Split,
  TrendingDown,
  TrendingUp,
  Wifi,
} from 'lucide-react'
import type { ExpenseItem, KitchenOrder, Product, StockItem } from '../lib/data'
import { money } from '../lib/data'
import { STORAGE_KEYS, readStorage } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'
import { StatCard } from '../components/UI'
import { MenuIcon } from '../components/MenuIcon'

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface BusinessProfile {
  name: string
  tagline?: string
  address?: string
  phone?: string
  currency: string
}

export interface UnifiedReportTicket {
  id: string
  invoiceNumber: string
  table: string
  orderType: string
  customer?: string
  items: { name: string; qty: number; price: number; total?: number; category?: string }[]
  subtotal: number
  taxAmount: number
  discountAmount: number
  deliveryFee: number
  total: number
  paidAmount: number
  paymentMethod: string
  paymentStatus: 'Paid' | 'Unpaid' | 'Refunded'
  timestamp: number
  paidAtStr: string
  cashier?: string
}

export interface UnifiedExpenseRecord {
  id: string
  title: string
  category: string
  amount: number
  paymentMethod: string
  timestamp: number
  dateStr: string
  recipient: string
}

// ─── Storage Helpers ──────────────────────────────────────────────────────────

function getStoredBusinessProfile(): BusinessProfile {
  try {
    const raw =
      localStorage.getItem('phoenix_business_profile') ||
      localStorage.getItem('phoenix_profile')
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        name: parsed.name || parsed.restaurantName || 'Phoenix Restro POS',
        tagline: parsed.tagline || parsed.branch || 'Executive Daily Sales Audit',
        address: parsed.address || '',
        phone: parsed.phone || parsed.contact || '',
        currency: parsed.currency || 'Rs.',
      }
    }
  } catch (e) {
    console.error('Error reading business profile:', e)
  }

  return {
    name: 'Phoenix Restro POS',
    tagline: 'Executive Daily Sales Audit',
    address: '',
    phone: '',
    currency: 'Rs.',
  }
}

function str(v: unknown, fallback = ''): string {
  return v != null && v !== '' ? String(v) : fallback
}
function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function parseItemTimestamp(item: Record<string, unknown>): number {
  if (typeof item.timestamp === 'number' && item.timestamp > 0) return item.timestamp
  if (typeof item.paidTimestamp === 'number' && item.paidTimestamp > 0) return item.paidTimestamp
  if (typeof item.createdAt === 'number' && item.createdAt > 0) return item.createdAt
  if (item.date) {
    const t = new Date(String(item.date)).getTime()
    if (!isNaN(t) && t > 0) return t
  }
  if (item.paidAt && typeof item.paidAt === 'string') {
    const t = new Date(item.paidAt).getTime()
    if (!isNaN(t) && t > 0) return t
  }
  if (item.createdAt && typeof item.createdAt === 'string') {
    const t = new Date(item.createdAt).getTime()
    if (!isNaN(t) && t > 0) return t
  }
  return Date.now()
}

function isSameDate(ts: number, targetYMD: string): boolean {
  const d = new Date(ts)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}` === targetYMD
}

function isWithinRange(
  ts: number,
  targetYMD: string,
  rangeType: 'Today' | 'Yesterday' | 'This week'
): boolean {
  const targetDate = new Date(`${targetYMD}T23:59:59`)
  if (isNaN(targetDate.getTime())) return true

  if (rangeType === 'Today') {
    return isSameDate(ts, targetYMD)
  }

  if (rangeType === 'Yesterday') {
    const yest = new Date(targetDate)
    yest.setDate(yest.getDate() - 1)
    const yYMD = yest.toISOString().slice(0, 10)
    return isSameDate(ts, yYMD)
  }

  if (rangeType === 'This week') {
    const startOfWeek = new Date(targetDate)
    const day = startOfWeek.getDay()
    startOfWeek.setDate(startOfWeek.getDate() - day)
    startOfWeek.setHours(0, 0, 0, 0)
    return ts >= startOfWeek.getTime() && ts <= targetDate.getTime()
  }

  return true
}

/**
 * Pure derivation of unified report tickets + expense records from raw
 * storage data and upstream props. Shared by lazy mount hydration and the
 * storage-event refresh so the logic stays in one place.
 */
function buildReportData(
  invoices: Record<string, unknown>[],
  orders: Record<string, unknown>[],
  expenses: Record<string, unknown>[],
  suppliers: Record<string, unknown>[],
  propOrders: KitchenOrder[] | undefined,
  propExpenses: Array<ExpenseItem | { label?: string; amount?: number }> | undefined,
  date: string,
): { tickets: UnifiedReportTicket[]; unifiedExpenses: UnifiedExpenseRecord[] } {
  // ── Tickets ────────────────────────────────────────────────────────────────
  const ticketMap = new Map<string, UnifiedReportTicket>()

  invoices.forEach((inv) => {
    const id = str(inv.invoiceNumber) || str(inv.id) || str(inv.orderId) || `INV-${Math.random()}`
    const ts = parseItemTimestamp(inv)
    ticketMap.set(id, {
      id,
      invoiceNumber: str(inv.invoiceNumber) || str(inv.id) || id,
      table: str(inv.table) || str(inv.orderType) || 'Counter',
      orderType: str(inv.orderType) || 'Dine-In',
      customer: str(inv.customer) || str(inv.customerName) || 'Walk-in Guest',
      items: Array.isArray(inv.items) ? (inv.items as UnifiedReportTicket['items']) : [],
      subtotal: num(inv.subtotal),
      taxAmount: num(inv.taxAmount, num(inv.tax)),
      discountAmount: num(inv.discountAmount, num(inv.discount)),
      deliveryFee: num(inv.deliveryFee),
      total: num(inv.total, num(inv.grandTotal, num(inv.paidAmount))),
      paidAmount: num(inv.paidAmount, num(inv.total)),
      paymentMethod: str(inv.paymentMethod) || str(inv.tender) || str(inv.method) || 'Cash',
      paymentStatus: str(inv.status) === 'Refunded' ? 'Refunded' : 'Paid',
      timestamp: ts,
      paidAtStr:
        str(inv.paidAt) ||
        new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      cashier: str(inv.cashier) || str(inv.server) || 'Admin',
    })
  })

  orders.forEach((ord) => {
    if (
      str(ord.paymentStatus) !== 'Paid' &&
      str(ord.status) !== 'Paid' &&
      str(ord.status) !== 'Completed' &&
      !ord.paidAt &&
      !ord.paidTimestamp
    ) {
      return
    }
    const id = str(ord.id) || str(ord.orderNumber) || str(ord.invoiceNumber) || `ORD-${Math.random()}`
    const matchKey = str(ord.invoiceNumber) || str(ord.orderNumber) || str(ord.id) || id
    if (!ticketMap.has(matchKey) && !ticketMap.has(id)) {
      const ts = parseItemTimestamp(ord)
      ticketMap.set(id, {
        id,
        invoiceNumber: matchKey,
        table: str(ord.table) || str(ord.orderType) || 'Counter',
        orderType: str(ord.orderType) || 'Dine-In',
        customer: str(ord.customer) || 'Walk-in Guest',
        items: Array.isArray(ord.items) ? (ord.items as UnifiedReportTicket['items']) : [],
        subtotal: num(ord.subtotal),
        taxAmount: num(ord.taxAmount),
        discountAmount: num(ord.discountAmount),
        deliveryFee: num(ord.deliveryFee),
        total: num(ord.total),
        paidAmount: num(ord.paidAmount, num(ord.total)),
        paymentMethod: str(ord.paymentMethod) || str(ord.tender) || 'Cash',
        paymentStatus: 'Paid',
        timestamp: ts,
        paidAtStr:
          str(ord.paidAt) ||
          new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        cashier: str(ord.server) || 'Staff',
      })
    }
  })

  if (Array.isArray(propOrders) && propOrders.length > 0) {
    propOrders.forEach((pOrd) => {
      if (pOrd.paymentStatus === 'Paid' && !ticketMap.has(String(pOrd.id))) {
        const ts = parseItemTimestamp(pOrd)
        ticketMap.set(String(pOrd.id), {
          id: String(pOrd.id),
          invoiceNumber: String(pOrd.id),
          table: pOrd.table || 'Counter',
          orderType: pOrd.serviceType || 'Dine-In',
          customer: 'Guest',
          items: (pOrd.items || []).map((it) => ({
            name: it.name,
            qty: it.qty,
            price: it.unitPrice || 0,
            total: it.totalPrice,
            category: it.category,
          })),
          subtotal: pOrd.subtotal || 0,
          taxAmount: pOrd.taxAmount || 0,
          discountAmount: pOrd.discountAmount || 0,
          deliveryFee: 0,
          total: pOrd.total || 0,
          paidAmount: pOrd.total || 0,
          paymentMethod: pOrd.paymentMethod || 'Cash',
          paymentStatus: 'Paid',
          timestamp: ts,
          paidAtStr:
            pOrd.paidAt != null
              ? String(pOrd.paidAt)
              : new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          cashier: pOrd.server || 'Staff',
        })
      }
    })
  }

  // ── Expense records ────────────────────────────────────────────────────────
  const unifiedExp: UnifiedExpenseRecord[] = []

  expenses.forEach((e, idx) => {
    const ts = parseItemTimestamp(e)
    unifiedExp.push({
      id: str(e.id) || `EXP-${idx}`,
      title: str(e.label) || str(e.title) || str(e.description) || str(e.name) || 'Operating Expense',
      category: str(e.category) || 'General Expense',
      amount: num(e.amount),
      paymentMethod: str(e.paymentMethod) || str(e.tender) || 'Cash',
      timestamp: ts,
      dateStr: str(e.date) || new Date(ts).toISOString().slice(0, 10),
      recipient: str(e.paidTo) || str(e.supplier) || str(e.vendor) || 'Counter Staff',
    })
  })

  suppliers.forEach((sp, idx) => {
    const ts = parseItemTimestamp(sp)
    unifiedExp.push({
      id: str(sp.id) || `SUPP-${idx}`,
      title: `Supplier PO: ${str(sp.supplierName) || str(sp.supplier) || 'Vendor'}`,
      category: 'Supplier Invoices',
      amount: num(sp.amount, num(sp.paidAmount)),
      paymentMethod: str(sp.paymentMethod) || str(sp.method) || 'Cash',
      timestamp: ts,
      dateStr: str(sp.date) || new Date(ts).toISOString().slice(0, 10),
      recipient: str(sp.supplierName) || 'Supplier',
    })
  })

  if (Array.isArray(propExpenses) && propExpenses.length > 0) {
    propExpenses.forEach((pe, idx) => {
      const row = pe as Record<string, unknown>
      if (!unifiedExp.some((x) => x.id === str(row.id) || `PEXP-${idx}`)) {
        unifiedExp.push({
          id: str(row.id) || `PEXP-${idx}`,
          title: str(row.label) || str(row.title) || 'Expense',
          category: str(row.category) || 'Operational',
          amount: num(row.amount),
          paymentMethod: str(row.paymentMethod) || 'Cash',
          timestamp: Date.now(),
          dateStr: date,
          recipient: str(row.recipient) || 'Staff',
        })
      }
    })
  }

  return { tickets: Array.from(ticketMap.values()), unifiedExpenses: unifiedExp }
}

// Tender classification resolver
type TenderCategory = 'cash' | 'card' | 'online' | 'other'

function classifyTender(methodStr: string = ''): TenderCategory {
  const m = String(methodStr).toLowerCase().trim()
  if (!m) return 'cash'
  if (
    m === 'cash' ||
    m.includes('cash') ||
    m.includes('cod') ||
    m.includes('counter') ||
    m.includes('currency') ||
    m === 'money'
  ) {
    return 'cash'
  }
  if (
    m.includes('card') ||
    m.includes('visa') ||
    m.includes('master') ||
    m.includes('debit') ||
    m.includes('credit') ||
    m.includes('pos') ||
    m.includes('amex') ||
    m.includes('swipe')
  ) {
    return 'card'
  }
  if (
    m.includes('online') ||
    m.includes('qr') ||
    m.includes('upi') ||
    m.includes('easypaisa') ||
    m.includes('jazzcash') ||
    m.includes('raast') ||
    m.includes('bank') ||
    m.includes('wallet') ||
    m.includes('transfer') ||
    m.includes('digital')
  ) {
    return 'online'
  }
  return 'other'
}

// ─── Thermal Z-Report Printer ──────────────────────────────────────────────────

function printThermalZReport({
  business,
  dateStr,
  period,
  tickets,
  grossSales,
  netSales,
  taxCollected,
  discountTotal,
  totalExpenses,
  cashSales,
  cardSales,
  onlineSales,
  otherSales,
  openingFloat,
  actualCash,
  expectedCash,
  overShort,
}: {
  business: BusinessProfile
  dateStr: string
  period: string
  tickets: UnifiedReportTicket[]
  grossSales: number
  netSales: number
  taxCollected: number
  discountTotal: number
  totalExpenses: number
  cashSales: number
  cardSales: number
  onlineSales: number
  otherSales: number
  openingFloat: number
  actualCash: number
  expectedCash: number
  overShort: number
}) {
  const printWindow = window.open('', '_blank', 'width=380,height=700')
  if (!printWindow) return

  const now = new Date()

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Z-REPORT - ${dateStr}</title>
        <style>
          @page { margin: 0; }
          body {
            font-family: 'Courier New', Courier, monospace;
            padding: 10px;
            width: 72mm;
            color: #000;
            background: #fff;
            margin: 0 auto;
            font-size: 12px;
          }
          .center { text-align: center; }
          .right { text-align: right; }
          .bold { font-weight: 900; }
          .divider { border-bottom: 1px dashed #000; margin: 8px 0; }
          .double-divider { border-bottom: 2px solid #000; margin: 8px 0; }
          .flex { display: flex; justify-content: space-between; margin-bottom: 4px; }
          .title { font-size: 15px; font-weight: 900; }
        </style>
      </head>
      <body>
        <div class="center">
          <div class="title">*** END OF DAY Z-REPORT ***</div>
          <div class="bold" style="margin-top: 4px; font-size: 13px;">${business.name.toUpperCase()}</div>
          ${business.address ? `<div style="font-size: 10px;">${business.address}</div>` : ''}
          ${business.phone ? `<div style="font-size: 10px;">Tel: ${business.phone}</div>` : ''}
          <div style="margin-top: 4px;">Period: ${period} (${dateStr})</div>
          <div>Printed: ${now.toLocaleDateString()} ${now.toLocaleTimeString()}</div>
        </div>

        <div class="double-divider"></div>

        <div class="bold" style="margin-bottom: 6px;">FINANCIAL SUMMARY</div>
        <div class="flex"><span>Settled Invoices:</span><span class="bold">${tickets.length}</span></div>
        <div class="flex"><span>Gross Revenue:</span><span class="bold">${money(grossSales)}</span></div>
        <div class="flex"><span>Tax Collected:</span><span>${money(taxCollected)}</span></div>
        <div class="flex"><span>Discounts Given:</span><span>-${money(discountTotal)}</span></div>
        <div class="divider"></div>
        <div class="flex bold" style="font-size: 13px;"><span>NET SALES:</span><span>${money(netSales)}</span></div>

        <div class="double-divider"></div>

        <div class="bold" style="margin-bottom: 6px;">PAYMENT BREAKDOWN</div>
        <div class="flex"><span>Cash Sales:</span><span>${money(cashSales)}</span></div>
        <div class="flex"><span>Credit/Debit Card:</span><span>${money(cardSales)}</span></div>
        <div class="flex"><span>Online / QR Pay:</span><span>${money(onlineSales)}</span></div>
        ${otherSales > 0 ? `<div class="flex"><span>Split / Other:</span><span>${money(otherSales)}</span></div>` : ''}

        <div class="double-divider"></div>

        <div class="bold" style="margin-bottom: 6px;">CASH DRAWER RECONCILIATION</div>
        <div class="flex"><span>(+) Opening Float:</span><span>${money(openingFloat)}</span></div>
        <div class="flex"><span>(+) Cash Inflow:</span><span>${money(cashSales)}</span></div>
        <div class="flex"><span>(-) Paid Expenses:</span><span>-${money(totalExpenses)}</span></div>
        <div class="divider"></div>
        <div class="flex bold"><span>EXPECTED IN DRAWER:</span><span>${money(expectedCash)}</span></div>
        <div class="flex"><span>ACTUAL COUNTED:</span><span>${money(actualCash)}</span></div>
        <div class="flex bold" style="font-size: 12px;">
          <span>OVER / SHORT:</span>
          <span>${overShort >= 0 ? '+' : ''}${money(overShort)} (${overShort === 0 ? 'BALANCED' : overShort > 0 ? 'OVER' : 'SHORT'})</span>
        </div>

        <div class="double-divider"></div>

        <div class="center" style="font-size: 10px; margin-top: 12px;">
          --- MANAGER SIGN-OFF ---<br/><br/>
          Signature: _______________________<br/><br/>
          * ${business.name.toUpperCase()} LAN NODE *
        </div>

        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 400);
          }
        </script>
      </body>
    </html>
  `)
  printWindow.document.close()
}

// ─── Component Props ───────────────────────────────────────────────────────────

export interface ReportsPageProps {
  notify: (message: string) => void
  orders?: KitchenOrder[]
  menuProducts?: Product[]
  stock?: StockItem[]
  actualCash?: number
  expenses?: (ExpenseItem | { label: string; amount: number })[]
  openingFloat?: number
}

// ─── Main Reports Component ────────────────────────────────────────────────────

export function ReportsPage({
  notify,
  orders: propOrders,
  menuProducts: propMenuProducts,
  stock: propStock,
  actualCash: propActualCash,
  expenses: propExpenses,
  openingFloat: propOpeningFloat,
}: ReportsPageProps) {
  const [range, setRange] = useState<'Today' | 'Yesterday' | 'This week'>('Today')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [activeTab, setActiveTab] = useState<'overview' | 'invoices' | 'expenses'>('overview')

  // Live unified state (hydrated lazily on mount — no effect, no render loop)
  const [rawTickets, setRawTickets] = useState<UnifiedReportTicket[]>(() => {
    try {
      const invoices =
        readStorage<Record<string, unknown>[] | null>(
          STORAGE_KEYS.INVOICES,
          null,
          STORAGE_KEYS.INVOICES_LEGACY
        ) ?? []
      const orders =
        readStorage<Record<string, unknown>[] | null>(
          STORAGE_KEYS.ORDERS,
          null,
          STORAGE_KEYS.ORDERS_LEGACY
        ) ?? []
      return buildReportData(
        Array.isArray(invoices) ? invoices : [],
        Array.isArray(orders) ? orders : [],
        [],
        [],
        propOrders,
        propExpenses,
        new Date().toISOString().slice(0, 10)
      ).tickets
    } catch (e) {
      console.error('Failed to hydrate report tickets:', e)
      return []
    }
  })
  const [rawExpenses, setRawExpenses] = useState<UnifiedExpenseRecord[]>(() => {
    try {
      const expList = readStorage<Record<string, unknown>[] | null>(STORAGE_KEYS.EXPENSES, null)
      const suppList = readStorage<Record<string, unknown>[] | null>(STORAGE_KEYS.SUPPLIER_PAYMENTS, null)
      return buildReportData(
        [],
        [],
        Array.isArray(expList) ? expList : [],
        Array.isArray(suppList) ? suppList : [],
        propOrders,
        propExpenses,
        new Date().toISOString().slice(0, 10)
      ).unifiedExpenses
    } catch (e) {
      console.error('Failed to hydrate report expenses:', e)
      return []
    }
  })
  const [stockItems, setStockItems] = useState<StockItem[]>(() => {
    try {
      const stockRaw = localStorage.getItem('phoenix_inventory_items') || localStorage.getItem('phoenix_inventory')
      if (stockRaw) return JSON.parse(stockRaw)
    } catch (e) {
      console.error('Failed to load inventory:', e)
    }
    return Array.isArray(propStock) ? propStock : []
  })
  const [openingFloat, setOpeningFloat] = useState<number>(() => {
    try {
      const activeShift = localStorage.getItem('phoenix_active_session') || localStorage.getItem('phoenix_shift_open')
      if (activeShift) {
        const parsed = JSON.parse(activeShift)
        const floatVal = Number(parsed.openingFloat ?? parsed.cashInDrawer ?? parsed.float)
        if (!isNaN(floatVal) && floatVal >= 0) return floatVal
      }
    } catch (e) {
      console.error('Failed to load shift settings:', e)
    }
    return propOpeningFloat || 0
  })
  const [actualCashInput, setActualCashInput] = useState(propActualCash || 0)
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(() => getStoredBusinessProfile())

  // ── Unified Hydration from localStorage ─────────────────────────
  const reloadDataFromStorage = useCallback(() => {
    setBusinessProfile(getStoredBusinessProfile())

    // Invoices, orders, expenses & supplier records via the shared pure builder
    try {
      const invoices =
        readStorage<Record<string, unknown>[] | null>(
          STORAGE_KEYS.INVOICES,
          null,
          STORAGE_KEYS.INVOICES_LEGACY
        )
      const orders =
        readStorage<Record<string, unknown>[] | null>(
          STORAGE_KEYS.ORDERS,
          null,
          STORAGE_KEYS.ORDERS_LEGACY
        )
      const expList = readStorage<Record<string, unknown>[] | null>(STORAGE_KEYS.EXPENSES, null)
      const suppList = readStorage<Record<string, unknown>[] | null>(STORAGE_KEYS.SUPPLIER_PAYMENTS, null)

      const { tickets, unifiedExpenses } = buildReportData(
        Array.isArray(invoices) ? invoices : [],
        Array.isArray(orders) ? orders : [],
        Array.isArray(expList) ? expList : [],
        Array.isArray(suppList) ? suppList : [],
        propOrders,
        propExpenses,
        date
      )
      setRawTickets(tickets)
      setRawExpenses(unifiedExpenses)
    } catch (e) {
      console.error('Failed to reload report data:', e)
    }

    // Inventory stock (canonical key first, legacy key for old installs)
    try {
      const stockRaw = localStorage.getItem('phoenix_inventory_items') || localStorage.getItem('phoenix_inventory')
      if (stockRaw) {
        setStockItems(JSON.parse(stockRaw))
      } else if (Array.isArray(propStock) && propStock.length > 0) {
        setStockItems(propStock)
      }
    } catch (e) {
      console.error('Failed to load inventory:', e)
    }

    // Shift & opening float
    try {
      const activeShift =
        localStorage.getItem('phoenix_active_session') ||
        localStorage.getItem('phoenix_shift_open')
      if (activeShift) {
        const parsed = JSON.parse(activeShift)
        const floatVal = Number(parsed.openingFloat ?? parsed.cashInDrawer ?? parsed.float)
        if (!isNaN(floatVal) && floatVal >= 0) {
          setOpeningFloat(floatVal)
        }
      } else if (typeof propOpeningFloat === 'number') {
        setOpeningFloat(propOpeningFloat)
      }
    } catch (e) {
      console.error('Failed to load shift settings:', e)
    }
  }, [propOrders, propExpenses, propStock, propOpeningFloat, date])

  // Live sync with storage events (setState happens in event handlers, not the
  // effect body, so this is render-safe). Mount data is hydrated lazily above.
  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getInvoices, getExpenses, subscribe } = usePhoenixSync()

  // Refresh reports when payments settle or expenses are logged via sync.
  useEffect(() => {
    const refresh = () => {
      // Touch the sync readers so the connection stays warm and the reload
      // reflects the latest shared-database state.
      getInvoices()
      getExpenses()
      reloadDataFromStorage()
    }
    const unsubPay = subscribe('payment:settled', refresh)
    const unsubExp = subscribe('expense:logged', refresh)
    return () => {
      unsubPay()
      unsubExp()
    }
  }, [subscribe, getInvoices, getExpenses, reloadDataFromStorage])

  // Keep in sync with local storage events
  useEffect(() => {
    window.addEventListener('storage', reloadDataFromStorage)
    window.addEventListener('phoenix:database-updated', reloadDataFromStorage)
    return () => {
      window.removeEventListener('storage', reloadDataFromStorage)
      window.removeEventListener('phoenix:database-updated', reloadDataFromStorage)
    }
  }, [reloadDataFromStorage])

  // ── Date-Filtered Transactions ──────────────────────────────────
  const paidTickets = useMemo(() => {
    return rawTickets.filter((t) => {
      if (t.paymentStatus !== 'Paid') return false
      return isWithinRange(t.timestamp, date, range)
    })
  }, [rawTickets, date, range])

  const filteredExpenses = useMemo(() => {
    return rawExpenses.filter((e) => isWithinRange(e.timestamp, date, range))
  }, [rawExpenses, date, range])

  // ── Financial Metrics ───────────────────────────────────────────
  const grossSales = useMemo(
    () => paidTickets.reduce((s, o) => s + (o.total || 0), 0),
    [paidTickets]
  )
  const taxCollected = useMemo(
    () => paidTickets.reduce((s, o) => s + (o.taxAmount || 0), 0),
    [paidTickets]
  )
  const discountTotal = useMemo(
    () => paidTickets.reduce((s, o) => s + (o.discountAmount || 0), 0),
    [paidTickets]
  )
  const netSales = useMemo(
    () => Math.max(0, grossSales - taxCollected - discountTotal),
    [grossSales, taxCollected, discountTotal]
  )
  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((s, e) => s + (e.amount || 0), 0),
    [filteredExpenses]
  )
  const itemCount = useMemo(
    () =>
      paidTickets.reduce(
        (s, o) => s + (o.items || []).reduce((si, i) => si + (i.qty || 0), 0),
        0
      ),
    [paidTickets]
  )
  const averageOrder = useMemo(
    () => (paidTickets.length > 0 ? grossSales / paidTickets.length : 0),
    [paidTickets, grossSales]
  )

  // ── Payment Breakdown (Accurate Classification) ─────────────────
  const cashSales = useMemo(
    () =>
      paidTickets
        .filter((o) => classifyTender(o.paymentMethod) === 'cash')
        .reduce((s, o) => s + (o.total || 0), 0),
    [paidTickets]
  )

  const cardSales = useMemo(
    () =>
      paidTickets
        .filter((o) => classifyTender(o.paymentMethod) === 'card')
        .reduce((s, o) => s + (o.total || 0), 0),
    [paidTickets]
  )

  const onlineSales = useMemo(
    () =>
      paidTickets
        .filter((o) => classifyTender(o.paymentMethod) === 'online')
        .reduce((s, o) => s + (o.total || 0), 0),
    [paidTickets]
  )

  const otherSales = useMemo(
    () =>
      paidTickets
        .filter((o) => classifyTender(o.paymentMethod) === 'other')
        .reduce((s, o) => s + (o.total || 0), 0),
    [paidTickets]
  )

  // ── Cash Drawer Reconciliation (Z-Count) ─────────────────────────
  const cashExpensesOutflow = useMemo(
    () =>
      filteredExpenses
        .filter((e) => classifyTender(e.paymentMethod) === 'cash')
        .reduce((s, e) => s + (e.amount || 0), 0),
    [filteredExpenses]
  )

  const expectedCash = openingFloat + cashSales - cashExpensesOutflow
  const overShort = actualCashInput - expectedCash

  // ── Hourly Sales Distribution ────────────────────────────────────
  const hourly = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const hour = i + 8 // 8:00 AM to 9:00 PM
      return paidTickets
        .filter((o) => {
          const d = o.timestamp ? new Date(o.timestamp) : new Date()
          return d.getHours() === hour
        })
        .reduce((s, o) => s + (o.total || 0), 0)
    })
  }, [paidTickets])

  const chartMax = Math.max(1, ...hourly)

  // ── Top Products (Aggregated Directly from Settled Invoices) ────
  const topProducts = useMemo(() => {
    const counts = new Map<string, { name: string; qty: number; revenue: number; category?: string }>()

    paidTickets.forEach((ticket) => {
      ;(ticket.items || []).forEach((it) => {
        const key = it.name.trim()
        const existing = counts.get(key) || { name: key, qty: 0, revenue: 0, category: it.category }
        existing.qty += it.qty || 1
        existing.revenue += (it.price || 0) * (it.qty || 1)
        counts.set(key, existing)
      })
    })

    const list = Array.from(counts.values()).sort((a, b) => b.qty - a.qty)

    // Fallback to prop menu products if no sales recorded yet
    if (list.length === 0 && Array.isArray(propMenuProducts)) {
      return propMenuProducts
        .filter((p) => p && typeof p.sold === 'number' && p.sold > 0)
        .sort((a, b) => (b.sold || 0) - (a.sold || 0))
        .slice(0, 5)
        .map((p) => ({ name: p.name, qty: p.sold || 0, revenue: (p.sold || 0) * p.price, category: p.category }))
    }

    return list.slice(0, 5)
  }, [paidTickets, propMenuProducts])

  // ── Inventory Valuation ──────────────────────────────────────────
  const stockValue = useMemo(() => {
    return stockItems.reduce((s, i) => {
      const qty = Number(i.stock ?? 0)
      const cost = Number(i.cost ?? 0)
      return s + qty * cost
    }, 0)
  }, [stockItems])

  const stockAlerts = useMemo(() => {
    return stockItems.filter((i) => {
      const qty = Number(i.stock ?? 0)
      const par = Number(i.par ?? 0)
      return par > 0 && qty < par
    }).length
  }, [stockItems])

  const formattedDate = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  // ── Action Handlers ──────────────────────────────────────────────
  const handlePrintA4 = () => {
    document.documentElement.dataset.printMode = 'report'
    window.print()
    notify('A4 Daily report sent to printer')
  }

  const handlePrintZReport = () => {
    printThermalZReport({
      business: businessProfile,
      dateStr: formattedDate,
      period: range,
      tickets: paidTickets,
      grossSales,
      netSales,
      taxCollected,
      discountTotal,
      totalExpenses,
      cashSales,
      cardSales,
      onlineSales,
      otherSales,
      openingFloat,
      actualCash: actualCashInput,
      expectedCash,
      overShort,
    })
    notify('Thermal Z-Report generated')
  }

  const downloadCSV = () => {
    const rows = [
      ['Invoice #', 'Paid Time', 'Table/Type', 'Customer', 'Payment Tender', 'Items Qty', 'Discount', 'Tax', 'Grand Total'],
      ...paidTickets.map((o) => [
        o.invoiceNumber || o.id,
        o.paidAtStr || '',
        o.table,
        o.customer || 'Guest',
        o.paymentMethod || 'Cash',
        String((o.items || []).reduce((s, i) => s + (i.qty || 0), 0)),
        String(o.discountAmount || 0),
        String(o.taxAmount || 0),
        String(o.total || 0),
      ]),
    ]

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `phoenix-sales-report-${date}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    notify('Sales report exported to CSV')
  }

  const overShortColour = overShort === 0 ? '#173b35' : overShort > 0 ? '#2f9062' : '#e03d3d'
  const overShortLabel =
    overShort === 0
      ? 'Balanced'
      : overShort > 0
      ? `Over by ${money(Math.abs(overShort))}`
      : `Short by ${money(Math.abs(overShort))}`

  return (
    <>
      {/* ─────────────────── A4 Print Stylesheet ─────────────────── */}
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm 14mm; }
          body > *:not(#root),
          .no-print, nav, header, aside, footer,
          button, input, label { display: none !important; }

          html, body, #root {
            background: #fff !important;
            color: #000 !important;
            font-size: 10pt !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .report-print { padding: 0 !important; max-width: 100% !important; }

          .p-header {
            display: flex !important;
            align-items: center;
            justify-content: space-between;
            border-bottom: 2.5pt solid #173b35;
            padding-bottom: 10pt;
            margin-bottom: 14pt;
          }
          .p-header .brand { font-size: 16pt; font-weight: 900; color: #173b35; }
          .p-header .sub   { font-size: 8pt; color: #6b7f7a; margin-top: 2pt; }
          .p-header .meta  { text-align: right; font-size: 8pt; color: #5d746e; line-height: 1.7; }

          .p-fin-grid {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr);
            gap: 0;
            border: 2pt solid #173b35;
            border-radius: 7pt;
            overflow: hidden;
            margin-bottom: 12pt;
          }
          .p-fin-cell {
            display: flex !important;
            flex-direction: column;
            padding: 10pt 14pt;
            border-right: 1pt solid #c8d4cf;
            background: #f7faf8;
          }
          .p-fin-cell:nth-child(3)  { border-right: none; }
          .p-fin-cell:nth-child(4),
          .p-fin-cell:nth-child(5),
          .p-fin-cell:nth-child(6)  { border-top: 1pt solid #c8d4cf; }
          .p-fin-cell:nth-child(6)  { border-right: none; }
          .p-fin-cell .lbl {
            font-size: 6.5pt; font-weight: 800; text-transform: uppercase;
            letter-spacing: 0.7pt; color: #7a8e88; margin-bottom: 3pt;
          }
          .p-fin-cell .val {
            font-size: 16pt; font-weight: 900; color: #173b35; line-height: 1;
          }
          .p-fin-cell .note { font-size: 6.5pt; color: #8fa39e; margin-top: 3pt; }
          .p-fin-cell.highlight { background: #173b35 !important; }
          .p-fin-cell.highlight .lbl  { color: #86b09e; }
          .p-fin-cell.highlight .val  { color: #fff; }
          .p-fin-cell.highlight .note { color: #86b09e; }

          .p-pay-grid {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr);
            border: 1.5pt solid #c8d4cf;
            border-radius: 7pt;
            overflow: hidden;
            margin-bottom: 12pt;
          }
          .p-pay-cell {
            display: flex !important;
            flex-direction: column;
            padding: 9pt 12pt;
            border-right: 1pt solid #dfe6e2;
            background: #fff;
          }
          .p-pay-cell:last-child { border-right: none; }
          .p-pay-cell .lbl  { font-size: 6pt; font-weight: 800; text-transform: uppercase; color: #7a8e88; margin-bottom: 3pt; }
          .p-pay-cell .val  { font-size: 13pt; font-weight: 900; color: #173b35; }

          .p-drawer {
            border: 1.5pt solid #c8d4cf;
            border-radius: 7pt;
            overflow: hidden;
            margin-bottom: 12pt;
            page-break-inside: avoid;
          }
          .p-drawer-header {
            padding: 7pt 12pt;
            background: #edf1ef;
            border-bottom: 1pt solid #c8d4cf;
            font-size: 8pt;
            font-weight: 900;
            color: #173b35;
            text-transform: uppercase;
          }
          .p-drawer-grid {
            display: grid !important;
            grid-template-columns: repeat(4, 1fr);
          }
          .p-drawer-cell {
            padding: 8pt 12pt;
            border-right: 1pt solid #e6ece9;
            display: flex !important;
            flex-direction: column;
          }
          .p-drawer-cell:last-child { border-right: none; }
          .p-drawer-cell .lbl  { font-size: 6pt; font-weight: 800; text-transform: uppercase; color: #7a8e88; margin-bottom: 2pt; }
          .p-drawer-cell .val  { font-size: 12pt; font-weight: 900; color: #173b35; }

          .p-overshort {
            border-top: 1.5pt solid #c8d4cf;
            padding: 8pt 12pt;
            display: flex !important;
            align-items: center;
            justify-content: space-between;
          }

          .p-orders {
            border: 1pt solid #c8d4cf;
            border-radius: 6pt;
            overflow: hidden;
            margin-bottom: 12pt;
            page-break-inside: avoid;
          }
          .p-tbl { width: 100%; border-collapse: collapse; font-size: 7.5pt; }
          .p-tbl th { text-align: left; padding: 5pt 7pt; font-size: 6pt; font-weight: 800; text-transform: uppercase; color: #6b7f7a; background: #f0f4f2; border-bottom: 1pt solid #dfe6e2; }
          .p-tbl td { padding: 4.5pt 7pt; border-bottom: 0.5pt solid #edf1ef; color: #2d4a44; }
          .p-tbl .tr { text-align: right; }
          .p-tbl .fb { font-weight: 800; }

          .p-footer {
            display: flex !important;
            justify-content: space-between;
            align-items: center;
            border-top: 1.5pt solid #dfe6e2;
            padding-top: 8pt;
            margin-top: 12pt;
            font-size: 6.5pt;
            color: #8a9b97;
          }

          .screen-only { display: none !important; }
          .print-only  { display: flex !important; }
          .print-only-block { display: block !important; }
          .print-only-grid  { display: grid !important; }
        }

        @media screen {
          .print-only,
          .print-only-block,
          .print-only-grid { display: none !important; }
        }
      `}</style>

      <div className="report-print space-y-5">
        {/* ═══════════════════════════════════════════════════
            PRINT LAYOUT (A4 Paper Printout)
        ═══════════════════════════════════════════════════ */}
        <div className="print-only p-header">
          <div>
            <div className="brand">{businessProfile.name}</div>
            <div className="sub">{businessProfile.tagline || 'Executive Daily Sales & Financial Audit'}</div>
          </div>
          <div className="meta">
            <div><strong>Audit Date:</strong> {formattedDate}</div>
            <div><strong>Period Filter:</strong> {range}</div>
            <div><strong>Generated:</strong> {new Date().toLocaleString()}</div>
          </div>
        </div>

        {/* Big Financial Summary Grid */}
        <div className="print-only-grid p-fin-grid">
          <div className="p-fin-cell highlight">
            <span className="lbl">Gross Sales</span>
            <span className="val">{money(grossSales)}</span>
            <span className="note">{paidTickets.length} settled tickets</span>
          </div>
          <div className="p-fin-cell">
            <span className="lbl">Tax Collected</span>
            <span className="val">{money(taxCollected)}</span>
            <span className="note">Included in receipts</span>
          </div>
          <div className="p-fin-cell">
            <span className="lbl">Discounts Given</span>
            <span className="val">{money(discountTotal)}</span>
            <span className="note">Promotions / VIP</span>
          </div>
          <div className="p-fin-cell highlight">
            <span className="lbl">Net Sales</span>
            <span className="val">{money(netSales)}</span>
            <span className="note">After tax &amp; discounts</span>
          </div>
          <div className="p-fin-cell">
            <span className="lbl">Total Expenses</span>
            <span className="val">{money(totalExpenses)}</span>
            <span className="note">{filteredExpenses.length} expense payouts</span>
          </div>
          <div className="p-fin-cell">
            <span className="lbl">Items Sold</span>
            <span className="val">{itemCount}</span>
            <span className="note">Avg check: {money(averageOrder)}</span>
          </div>
        </div>

        {/* Payment Methods */}
        <div className="print-only-grid p-pay-grid">
          <div className="p-pay-cell">
            <span className="lbl">💵 Cash Payments</span>
            <span className="val">{money(cashSales)}</span>
          </div>
          <div className="p-pay-cell">
            <span className="lbl">💳 Card Payments</span>
            <span className="val">{money(cardSales)}</span>
          </div>
          <div className="p-pay-cell">
            <span className="lbl">🌐 Online / QR / Other</span>
            <span className="val">{money(onlineSales + otherSales)}</span>
          </div>
        </div>

        {/* Cash Drawer Reconciliation */}
        <div className="print-only-block p-drawer">
          <div className="p-drawer-header">Cash Drawer Reconciliation (Z-Count)</div>
          <div className="print-only-grid p-drawer-grid">
            <div className="p-drawer-cell">
              <span className="lbl">Opening Float</span>
              <span className="val">{money(openingFloat)}</span>
            </div>
            <div className="p-drawer-cell">
              <span className="lbl">Cash Sales Inflow</span>
              <span className="val">{money(cashSales)}</span>
            </div>
            <div className="p-drawer-cell">
              <span className="lbl">Cash Expenses Paid</span>
              <span className="val">-{money(cashExpensesOutflow)}</span>
            </div>
            <div className="p-drawer-cell">
              <span className="lbl">Expected in Drawer</span>
              <span className="val">{money(expectedCash)}</span>
            </div>
          </div>
          <div className="p-overshort">
            <div>
              <div style={{ fontSize: '7pt', fontWeight: 800, color: '#5d746e' }}>ACTUAL COUNTED CASH</div>
              <div style={{ fontSize: '12pt', fontWeight: 900, color: '#173b35' }}>{money(actualCashInput)}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '7pt', fontWeight: 800, color: '#5d746e' }}>OVER / SHORT</div>
              <div style={{ fontSize: '13pt', fontWeight: 900, color: overShortColour }}>
                {overShort >= 0 ? '+' : ''}{money(overShort)} ({overShortLabel})
              </div>
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <div className="print-only-block p-orders">
          <table className="p-tbl">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Time</th>
                <th>Table</th>
                <th>Payment Tender</th>
                <th className="tr">Discount</th>
                <th className="tr">Tax</th>
                <th className="tr">Grand Total</th>
              </tr>
            </thead>
            <tbody>
              {paidTickets.slice(0, 35).map((o) => (
                <tr key={o.id}>
                  <td className="fb">{o.invoiceNumber || o.id}</td>
                  <td>{o.paidAtStr || '—'}</td>
                  <td>{o.table}</td>
                  <td>{o.paymentMethod || 'Cash'}</td>
                  <td className="tr">{money(o.discountAmount || 0)}</td>
                  <td className="tr">{money(o.taxAmount || 0)}</td>
                  <td className="tr fb">{money(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Print Footer */}
        <div className="print-only p-footer">
          <span>{businessProfile.name} · Confidential Financial Document</span>
          <span>Printed {new Date().toLocaleDateString()} at {new Date().toLocaleTimeString()}</span>
        </div>

        {/* ═══════════════════════════════════════════════════
            SCREEN UI
        ═══════════════════════════════════════════════════ */}
        <div className="screen-only space-y-5">
          {/* Top Control Toolbar */}
          <div className="no-print flex flex-col justify-between gap-3 rounded-2xl border border-[#dfe6e2] bg-white p-3.5 shadow-sm sm:flex-row sm:items-center">
            {/* View Mode Tabs */}
            <div className="flex items-center gap-1 rounded-xl bg-[#f0f4f2] p-1">
              <button
                onClick={() => setActiveTab('overview')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[10px] font-extrabold transition ${
                  activeTab === 'overview'
                    ? 'bg-white text-[#173b35] shadow-sm'
                    : 'text-[#748983] hover:text-[#173b35]'
                }`}
              >
                <TrendingUp size={13} /> Overview
              </button>
              <button
                onClick={() => setActiveTab('invoices')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[10px] font-extrabold transition ${
                  activeTab === 'invoices'
                    ? 'bg-white text-[#173b35] shadow-sm'
                    : 'text-[#748983] hover:text-[#173b35]'
                }`}
              >
                <ReceiptText size={13} /> Invoices ({paidTickets.length})
              </button>
              <button
                onClick={() => setActiveTab('expenses')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[10px] font-extrabold transition ${
                  activeTab === 'expenses'
                    ? 'bg-white text-[#173b35] shadow-sm'
                    : 'text-[#748983] hover:text-[#173b35]'
                }`}
              >
                <DollarSign size={13} /> Expenses ({filteredExpenses.length})
              </button>
            </div>

            {/* Date Picker & Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-[#f0f4f2] p-1">
                {(['Today', 'Yesterday', 'This week'] as const).map((item) => (
                  <button
                    key={item}
                    onClick={() => setRange(item)}
                    className={`rounded-lg px-3 py-1.5 text-[10px] font-extrabold transition ${
                      range === item
                        ? 'bg-white text-[#173b35] shadow-sm'
                        : 'text-[#748983] hover:text-[#173b35]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-3 py-1.5 text-[10px] font-bold text-[#173b35]">
                <CalendarDays size={14} className="text-[#ec6428]" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="bg-transparent font-extrabold outline-none"
                />
              </label>

              <button
                onClick={reloadDataFromStorage}
                title="Sync from Invoices & Expenses"
                className="flex items-center gap-1.5 rounded-xl border border-[#dfe6e2] bg-white p-2 text-[#173b35] shadow-sm hover:bg-[#f0f4f2]"
              >
                <RefreshCw size={13} />
              </button>

              <button
                onClick={downloadCSV}
                className="flex items-center gap-1.5 rounded-xl border border-[#dfe6e2] bg-white px-3.5 py-2 text-[10px] font-extrabold text-[#173b35] shadow-sm hover:bg-[#f0f4f2]"
              >
                <Download size={13} /> Export CSV
              </button>

              <button
                onClick={handlePrintZReport}
                className="flex items-center gap-1.5 rounded-xl bg-[#173b35] px-3.5 py-2 text-[10px] font-extrabold text-white shadow-sm hover:bg-[#122e29]"
              >
                <Receipt size={13} /> Z-Report Tape
              </button>

              <button
                onClick={handlePrintA4}
                className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-4 py-2 text-[10px] font-extrabold text-white shadow-sm hover:bg-[#de5a1f]"
              >
                <Printer size={13} /> Print Full A4
              </button>
            </div>
          </div>

          {/* ── Top Financial Metric Cards ── */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={CircleDollarSign}
              label="Gross revenue"
              value={money(grossSales)}
              meta={`${paidTickets.length} settled tickets`}
              tone="green"
            />
            <StatCard
              icon={TrendingUp}
              label="Net revenue"
              value={money(netSales)}
              meta="Excluding tax & discounts"
              tone="blue"
            />
            <StatCard
              icon={ShoppingBag}
              label="Average check"
              value={money(averageOrder)}
              meta={`${itemCount} total items sold`}
              tone="orange"
            />
            <StatCard
              icon={DollarSign}
              label="Total expenses"
              value={money(totalExpenses)}
              meta={`${filteredExpenses.length} operating payouts`}
              tone="red"
            />
          </div>

          {/* ── Tax / Discounts / Payment Summary Row ── */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-4 rounded-2xl border border-[#dfe6e2] bg-white px-5 py-4 shadow-sm">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#fff3eb]">
                <ReceiptText size={20} className="text-[#f36b2b]" />
              </div>
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#8a9b97]">Tax Collected</p>
                <p className="text-xl font-black text-[#173b35]">{money(taxCollected)}</p>
                <p className="text-[8px] font-semibold text-[#8fa09b]">Included in receipts</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-[#dfe6e2] bg-white px-5 py-4 shadow-sm">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#fff0f0]">
                <TrendingDown size={20} className="text-[#e03d3d]" />
              </div>
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#8a9b97]">Discounts Given</p>
                <p className="text-xl font-black text-[#173b35]">{money(discountTotal)}</p>
                <p className="text-[8px] font-semibold text-[#8fa09b]">Deducted from sales</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-[#dfe6e2] bg-white px-5 py-4 shadow-sm">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f5f0ff]">
                <Layers size={20} className="text-[#7c3aed]" />
              </div>
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#8a9b97]">Inventory Valuation</p>
                <p className="text-xl font-black text-[#173b35]">{money(stockValue)}</p>
                <p className="text-[8px] font-semibold text-[#8fa09b]">{stockAlerts} items below par</p>
              </div>
            </div>
          </div>

          {/* ── Payment Method Breakdown Cards ── */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: 'Cash payments',
                icon: Banknote,
                colour: 'bg-[#e8f6ed] text-[#2f9062]',
                total: cashSales,
                count: paidTickets.filter((o) => classifyTender(o.paymentMethod) === 'cash').length,
              },
              {
                label: 'Card payments',
                icon: CreditCard,
                colour: 'bg-[#e8f0fd] text-[#2563eb]',
                total: cardSales,
                count: paidTickets.filter((o) => classifyTender(o.paymentMethod) === 'card').length,
              },
              {
                label: 'Online / QR pay',
                icon: Wifi,
                colour: 'bg-[#fef3e8] text-[#d97706]',
                total: onlineSales,
                count: paidTickets.filter((o) => classifyTender(o.paymentMethod) === 'online').length,
              },
              {
                label: 'Split / Other',
                icon: Split,
                colour: 'bg-[#f3f0ff] text-[#7c3aed]',
                total: otherSales,
                count: paidTickets.filter((o) => classifyTender(o.paymentMethod) === 'other').length,
              },
            ].map(({ label, icon: Icon, colour, total, count }) => (
              <div key={label} className="flex items-center gap-3.5 rounded-2xl border border-[#dfe6e2] bg-white p-4 shadow-sm">
                <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${colour}`}>
                  <Icon size={20} />
                </div>
                <div>
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#8a9b97]">{label}</p>
                  <p className="text-lg font-black text-[#173b35]">{money(total)}</p>
                  <p className="text-[8px] font-bold text-[#91a19d]">{count} orders</p>
                </div>
              </div>
            ))}
          </div>

          {/* ── Cash Drawer Reconciliation (Z-Count) ── */}
          <div className="overflow-hidden rounded-[24px] border border-[#dfe6e2] bg-white shadow-sm">
            <div className="border-b border-[#edf1ef] px-6 py-4">
              <h2 className="text-sm font-black text-[#173b35]">Cash Drawer Reconciliation</h2>
              <p className="mt-0.5 text-[9px] text-[#879994]">
                Opening Float + Cash Sales Inflow − Cash Expenses = Expected Drawer Cash
              </p>
            </div>

            <div className="grid gap-px bg-[#e6ece9] sm:grid-cols-4">
              {[
                { label: 'Opening Float', value: money(openingFloat), note: 'Register base' },
                { label: 'Cash Sales Inflow', value: money(cashSales), note: 'Cash receipts' },
                { label: 'Cash Outflow (Expenses)', value: `-${money(cashExpensesOutflow)}`, note: 'Paid out from till' },
                { label: 'Expected Drawer Total', value: money(expectedCash), note: 'Float + cash in − out' },
              ].map(({ label, value, note }) => (
                <div key={label} className="bg-white px-5 py-4">
                  <p className="text-[9px] font-extrabold uppercase text-[#849792]">{label}</p>
                  <p className="mt-1 text-lg font-black text-[#173b35]">{value}</p>
                  <p className="mt-0.5 text-[8px] font-semibold text-[#9aa9a5]">{note}</p>
                </div>
              ))}
            </div>

            {/* Over/Short Row */}
            <div className="flex flex-col items-start justify-between gap-4 border-t border-[#edf1ef] bg-[#fafcfb] px-6 py-5 sm:flex-row sm:items-center">
              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#8a9b97]">
                  Actual Cash Counted in Drawer
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-[#173b35]">{businessProfile.currency}</span>
                  <input
                    type="number"
                    step="any"
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(parseFloat(e.target.value) || 0)}
                    className="w-40 rounded-xl border border-[#dfe6e2] bg-white px-3 py-2 text-lg font-black text-[#173b35] outline-none focus:border-[#2f9062]"
                  />
                </div>
              </div>

              <div
                className="flex flex-col items-end gap-0.5 rounded-2xl px-8 py-3.5 shadow-sm"
                style={{
                  background: overShort === 0 ? '#f0f4f2' : overShort > 0 ? '#e8f6ed' : '#fff0f0',
                }}
              >
                <span className="text-[9px] font-black uppercase tracking-wider" style={{ color: overShortColour }}>
                  Register Over / Short
                </span>
                <span className="text-2xl font-black" style={{ color: overShortColour }}>
                  {overShort >= 0 ? '+' : ''}
                  {money(overShort)}
                </span>
                <span className="text-[9px] font-extrabold" style={{ color: overShortColour }}>
                  {overShortLabel}
                </span>
              </div>
            </div>
          </div>

          {/* ── TAB CONTENT ── */}
          {activeTab === 'overview' && (
            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
              {/* Sales by Hour Chart */}
              <section className="rounded-[24px] border border-[#dfe6e2] bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#8a9b97]">
                      Hourly Throughput
                    </p>
                    <h2 className="mt-0.5 text-sm font-black text-[#173b35]">Paid Revenue by Hour</h2>
                  </div>
                  <span className="flex items-center gap-1 rounded-full bg-[#e8f6ed] px-3 py-1 text-[9px] font-extrabold text-[#2f9062]">
                    <ArrowUpRight size={12} />
                    {paidTickets.length} orders
                  </span>
                </div>

                <div className="mt-8 flex h-52 items-end gap-2 sm:gap-3">
                  {hourly.map((value, i) => (
                    <div key={i} className="group flex h-full flex-1 flex-col justify-end">
                      <div
                        className="relative min-h-1 rounded-t-lg bg-[#dfe9e4] transition hover:bg-[#f36b2b]"
                        style={{ height: `${Math.max(3, (value / chartMax) * 100)}%` }}
                      >
                        <span className="absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#173b35] px-2 py-1 text-[8px] font-black text-white shadow-lg group-hover:block">
                          {money(value)}
                        </span>
                      </div>
                      <span className="mt-2 text-center text-[8px] font-extrabold text-[#8da09a]">
                        {i + 8 > 12 ? i - 4 : i + 8}
                        {i + 8 >= 12 ? 'p' : 'a'}
                      </span>
                    </div>
                  ))}
                </div>

                {paidTickets.length === 0 && (
                  <p className="mt-3 text-center text-[10px] font-bold text-[#91a19d]">
                    No paid orders recorded for this period.
                  </p>
                )}
              </section>

              {/* Top Products */}
              <section className="rounded-[24px] border border-[#dfe6e2] bg-white p-5 shadow-sm">
                <div className="mb-4">
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#ec6428]">
                    Sales Ranking
                  </p>
                  <h2 className="mt-0.5 text-sm font-black text-[#173b35]">Top Selling Menu Items</h2>
                </div>

                <div className="space-y-3.5">
                  {topProducts.map((item, i) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <span className="w-4 text-center text-[11px] font-black text-[#a0adaa]">{i + 1}</span>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff1e8] text-[#d65c25]">
                        <MenuIcon category={item.category || item.name} size={18} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between text-[11px] font-extrabold text-[#173b35]">
                          <span className="truncate">{item.name}</span>
                          <span>{item.qty} sold ({money(item.revenue)})</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#edf1ef]">
                          <div
                            className="h-full rounded-full bg-[#f36b2b]"
                            style={{
                              width: `${(item.qty / Math.max(1, topProducts[0]?.qty || 1)) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  {topProducts.length === 0 && (
                    <div className="py-10 text-center">
                      <PackageOpen className="mx-auto text-[#9cabA6]" size={24} />
                      <p className="mt-2 text-[10px] font-extrabold text-[#758983]">
                        Settle orders in POS to generate top seller ranks.
                      </p>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ── INVOICES TAB ── */}
          {activeTab === 'invoices' && (
            <div className="rounded-[24px] border border-[#dfe6e2] bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-[#173b35]">Settled Invoices Ledger</h2>
                  <p className="text-[9px] text-[#879994]">Real-time records from POS checkout & Invoice Records</p>
                </div>
                <span className="rounded-full bg-[#e8f6ed] px-3 py-1 text-[10px] font-extrabold text-[#2f9062]">
                  {paidTickets.length} invoices settled
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#edf1ef] text-[9px] font-extrabold uppercase text-[#8a9b97]">
                      <th className="pb-3">Invoice #</th>
                      <th className="pb-3">Time</th>
                      <th className="pb-3">Customer / Table</th>
                      <th className="pb-3">Payment Tender</th>
                      <th className="pb-3 text-right">Items</th>
                      <th className="pb-3 text-right">Discount</th>
                      <th className="pb-3 text-right">Tax</th>
                      <th className="pb-3 text-right">Grand Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf1ef]">
                    {paidTickets.map((t) => (
                      <tr key={t.id} className="hover:bg-[#fafcfb]">
                        <td className="py-3 font-black text-[#173b35]">{t.invoiceNumber || t.id}</td>
                        <td className="py-3 text-[#758983]">{t.paidAtStr}</td>
                        <td className="py-3">
                          <span className="font-extrabold text-[#173b35]">{t.customer || 'Walk-in'}</span>
                          <span className="ml-1.5 rounded-md bg-[#edf1ef] px-1.5 py-0.5 text-[8px] font-bold text-[#5c726c]">
                            {t.table}
                          </span>
                        </td>
                        <td className="py-3">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[9px] font-extrabold ${
                              classifyTender(t.paymentMethod) === 'cash'
                                ? 'bg-[#e8f6ed] text-[#2f9062]'
                                : classifyTender(t.paymentMethod) === 'card'
                                ? 'bg-[#e8f0fd] text-[#2563eb]'
                                : 'bg-[#fef3e8] text-[#d97706]'
                            }`}
                          >
                            {t.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3 text-right font-bold text-[#5c726c]">
                          {(t.items || []).reduce((s, i) => s + (i.qty || 0), 0)}
                        </td>
                        <td className="py-3 text-right font-bold text-[#e03d3d]">
                          {t.discountAmount ? `-${money(t.discountAmount)}` : '—'}
                        </td>
                        <td className="py-3 text-right font-bold text-[#758983]">
                          {t.taxAmount ? money(t.taxAmount) : '—'}
                        </td>
                        <td className="py-3 text-right font-black text-[#173b35]">{money(t.total)}</td>
                      </tr>
                    ))}

                    {paidTickets.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-[#8a9b97]">
                          No invoices recorded for this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── EXPENSES TAB ── */}
          {activeTab === 'expenses' && (
            <div className="rounded-[24px] border border-[#dfe6e2] bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-[#173b35]">Operating Expenses Ledger</h2>
                  <p className="text-[9px] text-[#879994]">Synchronized from Expenses &amp; Supplier Purchase Payouts</p>
                </div>
                <span className="rounded-full bg-[#fff0f0] px-3 py-1 text-[10px] font-extrabold text-[#e03d3d]">
                  {filteredExpenses.length} expense payouts ({money(totalExpenses)})
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#edf1ef] text-[9px] font-extrabold uppercase text-[#8a9b97]">
                      <th className="pb-3">Title / Description</th>
                      <th className="pb-3">Category</th>
                      <th className="pb-3">Paid To / Recipient</th>
                      <th className="pb-3">Payment Tender</th>
                      <th className="pb-3">Date</th>
                      <th className="pb-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf1ef]">
                    {filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#fafcfb]">
                        <td className="py-3 font-black text-[#173b35]">{exp.title}</td>
                        <td className="py-3">
                          <span className="rounded-md bg-[#edf1ef] px-2 py-0.5 text-[9px] font-extrabold text-[#5c726c]">
                            {exp.category}
                          </span>
                        </td>
                        <td className="py-3 text-[#5c726c]">{exp.recipient}</td>
                        <td className="py-3">
                          <span className="rounded-md bg-[#f0f4f2] px-2 py-0.5 text-[9px] font-bold text-[#173b35]">
                            {exp.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3 text-[#758983]">{exp.dateStr}</td>
                        <td className="py-3 text-right font-black text-[#e03d3d]">
                          -{money(exp.amount)}
                        </td>
                      </tr>
                    ))}

                    {filteredExpenses.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#8a9b97]">
                          No expenses recorded for this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

// ── Backward & Forward Compatibility Re-Export ────────────────────────────────
export { ReportsPage as ReportsLive }
export default ReportsPage