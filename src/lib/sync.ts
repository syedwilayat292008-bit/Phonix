/**
 * ============================================================================
 * PHOENIX RESTRO POS - SYNC LAYER (src/lib/sync.ts)
 * ============================================================================
 * Provides the `usePhoenixSync` hook used by every page to read and mutate
 * shared business data (menu, orders, inventory, expenses, profile, staff)
 * and to react to changes made elsewhere (other tabs / the LAN server).
 *
 * There is no dedicated backend in this build, so the hook is backed by the
 * unified localStorage layer (src/lib/storage.ts). Storage writes dispatch a
 * `phoenix:database-updated` event which the subscribe() emitter translates
 * into the named events the pages listen for:
 *
 *   stock:updated        → inventory changed
 *   order:created        → a new order was submitted
 *   order:status_changed → an order's kitchen status changed
 *   payment:settled      → an order was paid / an invoice was recorded
 *   expense:logged       → an expense was recorded
 *
 * This mirrors a LAN-sync architecture while remaining fully functional
 * in standalone (single-terminal) mode.
 * ============================================================================
 */

import { useCallback, useEffect, useState } from 'react'
import type {
  BusinessProfile,
  ExpenseItem,
  Invoice,
  KitchenOrder,
  OrderStatus,
  Product,
  StaffMember,
  StockItem,
} from './data'
import {
  buildInvoiceNumber,
  normalizeProduct,
  normalizeStockItem,
} from './data'
import { STORAGE_KEYS, readStorage, writeStorage } from './storage'

// ─── Module-level read helpers (shared by the hook and the event emitter) ────

function readMenuRaw(): Product[] {
  const raw = readStorage<unknown[]>(STORAGE_KEYS.MENU, [], STORAGE_KEYS.MENU_LEGACY)
  return Array.isArray(raw) ? raw.map((p, i) => normalizeProduct(p, i)) : []
}

function readOrdersRaw(): KitchenOrder[] {
  const raw = readStorage<KitchenOrder[]>(STORAGE_KEYS.ORDERS, [], STORAGE_KEYS.ORDERS_LEGACY)
  return Array.isArray(raw) ? raw : []
}

function readInventoryRaw(): StockItem[] {
  const raw = readStorage<unknown[]>(STORAGE_KEYS.INVENTORY, [], STORAGE_KEYS.INVENTORY_LEGACY)
  return Array.isArray(raw) ? raw.map((s, i) => normalizeStockItem(s, i)) : []
}

function readExpensesRaw(): ExpenseItem[] {
  const raw = readStorage<ExpenseItem[]>(STORAGE_KEYS.EXPENSES, [])
  return Array.isArray(raw) ? raw : []
}

function readInvoicesRaw(): Invoice[] {
  const raw = readStorage<Invoice[]>(STORAGE_KEYS.INVOICES, [], STORAGE_KEYS.INVOICES_LEGACY)
  return Array.isArray(raw) ? raw : []
}

const DEFAULT_PROFILE: BusinessProfile = {
  companyName: 'Restaurant POS',
  restaurantType: 'Food & Dining',
  phone: '',
  address: '',
  currency: 'PKR',
  logo: '',
  ownerName: 'Admin',
  staffPin: '1234',
}

// ─── Subscribe emitter ───────────────────────────────────────────────────────

type SyncCallback = (arg: unknown) => void
const syncListeners = new Map<string, Set<SyncCallback>>()

function emitSync(event: string, arg: unknown): void {
  const set = syncListeners.get(event)
  if (!set) return
  set.forEach((cb) => cb(arg))
}

/** Translates a storage-update event into the named sync events pages use. */
function handleDatabaseUpdated(event: Event): void {
  const key = (event as CustomEvent).detail?.key as string | undefined

  if (key === STORAGE_KEYS.INVENTORY || !key) {
    emitSync('stock:updated', readInventoryRaw())
  }
  if (key === STORAGE_KEYS.ORDERS || !key) {
    const orders = readOrdersRaw()
    emitSync('order:created', orders[0] ?? null)
    emitSync('order:status_changed', undefined)
  }
  if (key === STORAGE_KEYS.INVOICES || !key) {
    emitSync('payment:settled', undefined)
  }
  if (key === STORAGE_KEYS.EXPENSES || !key) {
    emitSync('expense:logged', undefined)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('phoenix:database-updated', handleDatabaseUpdated)
  window.addEventListener('storage', handleDatabaseUpdated)
}

// ─── Print helper ─────────────────────────────────────────────────────────────

/**
 * Best-effort raw thermal print. In a browser the actual ESC/POS byte stream
 * requires a LAN printer driver; here we open a print window with the raw
 * text. `printerIp`, `silent` and `kickDrawer` are accepted for API parity
 * with the LAN-print path and best-effort behaviour.
 */
async function printRawThermal(
  text: string,
  printerIp?: string,
  silent?: boolean,
  kickDrawer?: boolean
): Promise<boolean> {
  void printerIp
  void silent
  void kickDrawer
  try {
    const win = window.open('', '_blank', 'width=380,height=600')
    if (!win) return false
    const doc = win.document
    doc.write(`<pre style="font-family:monospace;white-space:pre">${escapeHtml(text)}</pre>`)
    doc.close()
    win.focus()
    win.print()
    return true
  } catch {
    return false
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export type PhoenixSync = {
  isConnected: boolean
  subscribe: <T = unknown>(event: string, cb: (arg: T) => void) => () => void
  getMenu: () => Promise<Product[]>
  getOrders: () => Promise<KitchenOrder[]>
  getInvoices: () => Promise<KitchenOrder[]>
  getInventory: () => Promise<StockItem[]>
  getExpenses: () => Promise<ExpenseItem[]>
  getProfile: () => Promise<BusinessProfile>
  submitOrder: (orderData: Partial<KitchenOrder>) => Promise<{ invoiceNumber: string }>
  updateOrderStatus: (orderId: string, nextStatus: OrderStatus) => Promise<void>
  saveInventory: (items: StockItem[]) => Promise<void>
  createExpense: (item: Partial<ExpenseItem>) => Promise<void>
  saveProfile: (profile: Partial<BusinessProfile>) => Promise<void>
  verifyPin: (pin: string) => Promise<{ success: boolean; user: StaffMember | null }>
  printRawThermal: (
    text: string,
    printerIp?: string,
    silent?: boolean,
    kickDrawer?: boolean
  ) => Promise<boolean>
}

export function usePhoenixSync(): PhoenixSync {
  const [isConnected, setIsConnected] = useState<boolean>(
    () => !!localStorage.getItem('phoenix_server_ip')
  )

  useEffect(() => {
    const handler = () => setIsConnected(!!localStorage.getItem('phoenix_server_ip'))
    window.addEventListener('storage', handler)
    window.addEventListener('phoenix:database-updated', handler)
    return () => {
      window.removeEventListener('storage', handler)
      window.removeEventListener('phoenix:database-updated', handler)
    }
  }, [])

  const subscribe = useCallback(
    <T,>(event: string, cb: (arg: T) => void): (() => void) => {
      if (!syncListeners.has(event)) syncListeners.set(event, new Set())
      syncListeners.get(event)!.add(cb as SyncCallback)
      return () => {
        syncListeners.get(event)?.delete(cb as SyncCallback)
      }
    },
    []
  )

  const getMenu = useCallback(() => Promise.resolve(readMenuRaw()), [])

  const getOrders = useCallback(() => Promise.resolve(readOrdersRaw()), [])

  const getInvoices = useCallback(() => {
    const paid = readOrdersRaw().filter((o) => o.paymentStatus === 'Paid')
    return Promise.resolve(paid)
  }, [])

  const getInventory = useCallback(() => Promise.resolve(readInventoryRaw()), [])

  const getExpenses = useCallback(() => Promise.resolve(readExpensesRaw()), [])

  const getProfile = useCallback(
    () =>
      Promise.resolve(
        readStorage<BusinessProfile | null>(STORAGE_KEYS.PROFILE, null, STORAGE_KEYS.PROFILE_LEGACY) ??
          DEFAULT_PROFILE
      ),
    []
  )

  const submitOrder = useCallback(async (orderData: Partial<KitchenOrder>) => {
    const orders = readOrdersRaw()
    const invoices = readInvoicesRaw()
    const invoiceNumber = buildInvoiceNumber(invoices)
    const now = Date.now()
    const maxId = orders.reduce((max, o) => {
      const n = Number(String(o.id).replace(/\D/g, ''))
      return Number.isNaN(n) ? max : Math.max(max, n)
    }, 1000)

    const order: KitchenOrder = {
      id: `K-${maxId + 1}`,
      invoiceNumber,
      receiptNumber: invoiceNumber,
      table: orderData.table ?? 'Counter',
      source: orderData.source ?? 'Takeaway',
      serviceType: orderData.serviceType ?? 'Dine-In',
      placed: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: now,
      timestamp: now,
      elapsed: 0,
      status: orderData.status ?? 'Pending',
      subtotal: orderData.subtotal ?? 0,
      taxRate: orderData.taxRate ?? 0,
      taxAmount: orderData.taxAmount ?? 0,
      discountRate: orderData.discountRate ?? 0,
      discountAmount: orderData.discountAmount ?? 0,
      total: orderData.total ?? orderData.subtotal ?? 0,
      paymentMethod: orderData.paymentMethod ?? 'Cash',
      paymentStatus: orderData.paymentStatus ?? 'Unpaid',
      cashier: orderData.cashier,
      server: orderData.server,
      customerName: orderData.customerName,
      customerPhone: orderData.customerPhone,
      items: orderData.items ?? [],
    }

    writeStorage(STORAGE_KEYS.ORDERS, [order, ...orders], STORAGE_KEYS.ORDERS_LEGACY)

    // Record a sequential invoice when the order is already paid.
    if (order.paymentStatus === 'Paid') {
      const newInvoice: Invoice = {
        id: invoiceNumber,
        orderId: order.id,
        invoiceNumber,
        createdAt: now,
        date: new Date().toLocaleDateString(),
        time: order.placed,
        table: order.table,
        source: order.source,
        cashier: order.cashier ?? 'Admin',
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        subtotal: order.subtotal,
        taxRate: order.taxRate,
        taxAmount: order.taxAmount,
        discountRate: order.discountRate,
        discountAmount: order.discountAmount,
        total: order.total,
        amountTendered: order.total,
        changeAmount: 0,
        paymentMethod: order.paymentMethod ?? 'Cash',
        status: 'Paid',
        items: order.items.map((item) => ({
          productId: item.productId,
          name: item.name,
          qty: item.qty,
          unitPrice: item.unitPrice ?? 0,
          totalPrice: (item.unitPrice ?? 0) * item.qty,
        })),
      }
      writeStorage(
        STORAGE_KEYS.INVOICES,
        [newInvoice, ...invoices.filter((i) => i.orderId !== order.id)],
        STORAGE_KEYS.INVOICES_LEGACY
      )
    }

    return { invoiceNumber }
  }, [])

  const updateOrderStatus = useCallback(async (orderId: string, nextStatus: OrderStatus) => {
    const orders = readOrdersRaw()
    const updated = orders.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    writeStorage(STORAGE_KEYS.ORDERS, updated, STORAGE_KEYS.ORDERS_LEGACY)
  }, [])

  const saveInventory = useCallback(async (items: StockItem[]) => {
    const normalized = items.map((it, i) => normalizeStockItem(it, i))
    writeStorage(STORAGE_KEYS.INVENTORY, normalized, STORAGE_KEYS.INVENTORY_LEGACY)
  }, [])

  const createExpense = useCallback(async (item: Partial<ExpenseItem>) => {
    const expenses = readExpensesRaw()
    const newExpense: ExpenseItem = {
      id: String(Date.now()),
      title: item.title ?? 'Expense',
      description: item.description,
      category: item.category ?? 'General',
      amount: Number(item.amount) || 0,
      date: item.date ?? new Date().toISOString().slice(0, 10),
      supplier: item.supplier,
      status: item.status ?? 'Paid',
    }
    writeStorage(STORAGE_KEYS.EXPENSES, [newExpense, ...expenses])
  }, [])

  const saveProfile = useCallback(async (profile: Partial<BusinessProfile>) => {
    const full: BusinessProfile = { ...DEFAULT_PROFILE, ...profile }
    writeStorage(STORAGE_KEYS.PROFILE, full, STORAGE_KEYS.PROFILE_LEGACY)
  }, [])

  const verifyPin = useCallback(
    async (pin: string) => {
      const staff = readStorage<StaffMember[]>(STORAGE_KEYS.STAFF, [], STORAGE_KEYS.STAFF_LEGACY)
      const user = (Array.isArray(staff) ? staff : []).find(
        (s) => s.pin === pin && s.active
      ) ?? null
      return { success: !!user, user }
    },
    []
  )

  const printRaw = printRawThermal

  return {
    isConnected,
    subscribe,
    getMenu,
    getOrders,
    getInvoices,
    getInventory,
    getExpenses,
    getProfile,
    submitOrder,
    updateOrderStatus,
    saveInventory,
    createExpense,
    saveProfile,
    verifyPin,
    printRawThermal: printRaw,
  }
}
