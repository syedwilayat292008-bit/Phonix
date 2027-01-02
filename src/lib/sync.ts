// src/lib/sync.ts
import { useEffect, useState, useCallback } from 'react'
import type {
  BusinessProfile,
  ExpenseItem,
  KitchenOrder,
  OrderStatus,
  Product,
  ShiftRecord,
  StockItem,
} from './data'

// ─── CONFIGURATION & URL RESOLUTION ──────────────────────────────────────────

export function getServerBaseUrl(): string {
  const customIp = localStorage.getItem('phoenix_server_ip')
  if (customIp && customIp.trim()) {
    const cleanIp = customIp.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
    return cleanIp.includes(':') ? `http://${cleanIp}` : `http://${cleanIp}:9000`
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname || 'localhost'
    const port = window.location.port

    // If served directly by FastAPI (e.g. port 9000), use same origin
    if (port === '9000') {
      return window.location.origin
    }

    // If running in Vite dev server (e.g. 5173), target port 9000 on same host
    return `http://${hostname}:9000`
  }

  return 'http://localhost:9000'
}

export function getServerWsUrl(): string {
  const httpUrl = getServerBaseUrl()
  return httpUrl.replace(/^http/, 'ws') + '/ws'
}

// ─── LOCAL STORAGE FALLBACK HELPERS ──────────────────────────────────────────

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    window.dispatchEvent(new Event('phoenix:database-updated'))
    window.dispatchEvent(new Event('storage'))
  } catch (e) {
    console.error(`Local cache write failed for ${key}:`, e)
  }
}

// ─── SINGLETON SYNC SERVICE CLASS ─────────────────────────────────────────────

type EventCallback = (data: unknown) => void

class PhoenixSyncService {
  private ws: WebSocket | null = null
  private listeners: Map<string, Set<EventCallback>> = new Map()
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private isConnecting = false
  public isConnected = false

  constructor() {
    if (typeof window !== 'undefined') {
      this.purgeStaleOfflineQueues()
      this.initWebSocket()
    }
  }

  // ── Purge stale offline queues on init ────────────────────────────────────
  // Prevents continuous retry loops of bad payloads by clearing leftover
  // offline order queues left from prior failed syncs.
  private purgeStaleOfflineQueues() {
    const staleKeys = ['phoenix_orders_offline', 'phoenix_pending_orders']
    staleKeys.forEach((key) => {
      try {
        localStorage.removeItem(key)
      } catch (e) {
        console.warn(`[Phoenix Sync] Failed to purge stale queue ${key}:`, e)
      }
    })
  }

  // ── WebSocket Connection Manager ─────────────────────────────────────────
  public initWebSocket() {
    if (this.ws || this.isConnecting) return

    this.isConnecting = true
    const wsUrl = getServerWsUrl()

    try {
      this.ws = new WebSocket(wsUrl)

      this.ws.onopen = () => {
        this.isConnected = true
        this.isConnecting = false
        console.log(`[Phoenix Sync] Connected to LAN Hub: ${wsUrl}`)
        this.emitLocal('connection:changed', { connected: true })
      }

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          if (payload && payload.event) {
            this.handleRemoteEvent(payload.event, payload.data)
          }
        } catch (e) {
          console.error('[Phoenix Sync] Message parse error:', e)
        }
      }

      this.ws.onerror = () => {
        this.isConnected = false
        this.isConnecting = false
      }

      this.ws.onclose = () => {
        this.isConnected = false
        this.isConnecting = false
        this.ws = null
        this.emitLocal('connection:changed', { connected: false })

        // Auto-reconnect after 3 seconds
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
        this.reconnectTimer = setTimeout(() => {
          this.initWebSocket()
        }, 3000)
      }
    } catch {
      this.isConnected = false
      this.isConnecting = false
      this.ws = null
    }
  }

  // ── Event Subscription ───────────────────────────────────────────────────
  public on(event: string, callback: EventCallback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event)!.add(callback)
    return () => {
      this.listeners.get(event)?.delete(callback)
    }
  }

  private emitLocal(event: string, data: unknown) {
    const callbacks = this.listeners.get(event)
    if (callbacks) {
      callbacks.forEach((cb) => {
        try {
          cb(data)
        } catch (e) {
          console.error(`Error in event listener for ${event}:`, e)
        }
      })
    }
  }

  private handleRemoteEvent(event: string, data: unknown) {
    const d = data as Record<string, unknown> & { id?: string | number; status?: OrderStatus }

    // 1. Update localStorage cache automatically
    if (event === 'order:created' || event === 'payment:settled') {
      const orders = readLocal<KitchenOrder[]>('phoenix_orders', [])
      const updated = [data, ...orders.filter((o) => o.id !== d.id)]
      writeLocal('phoenix_orders', updated)

      if (event === 'payment:settled') {
        const invoices = readLocal<KitchenOrder[]>('phoenix_invoices', [])
        writeLocal('phoenix_invoices', [data, ...invoices.filter((i) => i.id !== d.id)])
      }
    } else if (event === 'order:status_changed') {
      const orders = readLocal<KitchenOrder[]>('phoenix_orders', [])
      const updated = orders.map((o) => (o.id === d.id ? { ...o, status: d.status as OrderStatus } : o))
      writeLocal('phoenix_orders', updated)
    } else if (event === 'stock:updated') {
      writeLocal('phoenix_inventory', data)
      writeLocal('phoenix_inventory_items', data)
    } else if (event === 'menu:updated') {
      if (Array.isArray(data) && data.length > 0) {
        writeLocal('phoenix_menu_products', data)
      }
    } else if (event === 'expense:logged') {
      const expenses = readLocal<ExpenseItem[]>('phoenix_expenses', [])
      writeLocal('phoenix_expenses', [data, ...expenses.filter((e) => e.id !== d.id)])
    } else if (event === 'profile:updated') {
      writeLocal('phoenix_business_profile', data)
      writeLocal('phoenix_profile', data)
    }

    // 2. Notify active UI components
    this.emitLocal(event, data)
  }

  // ── Universal REST HTTP Engine with Offline Fallback ─────────────────────
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${getServerBaseUrl()}${endpoint}`
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)

    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      })
      clearTimeout(timeout)
      if (!res.ok) throw new Error(`HTTP Error ${res.status}: ${res.statusText}`)
      return await res.json()
    } catch (err) {
      clearTimeout(timeout)
      throw err
    }
  }

  // ── Core API Sync Methods ────────────────────────────────────────────────

  // 1. Business Profile
  public async getProfile(): Promise<BusinessProfile> {
    try {
      const profile = await this.request<BusinessProfile>('/api/profile')
      writeLocal('phoenix_business_profile', profile)
      return profile
    } catch {
      return readLocal<BusinessProfile>('phoenix_business_profile', {
        companyName: 'Phoenix Restro POS',
        currency: 'Rs.',
      } as BusinessProfile)
    }
  }

  public async saveProfile(profile: Partial<BusinessProfile>): Promise<void> {
    writeLocal('phoenix_business_profile', profile)
    try {
      await this.request('/api/profile', {
        method: 'POST',
        body: JSON.stringify(profile),
      })
    } catch {
      console.warn('Profile saved to local cache (offline).')
    }
  }

  // 2. Orders & Checkout
  public async getOrders(status?: OrderStatus): Promise<KitchenOrder[]> {
    try {
      const endpoint = status ? `/api/orders?status=${status}` : '/api/orders'
      const orders = await this.request<KitchenOrder[]>(endpoint)
      writeLocal('phoenix_orders', orders)
      return orders
    } catch {
      const local = readLocal<KitchenOrder[]>('phoenix_orders', [])
      return status ? local.filter((o) => o.status === status) : local
    }
  }

  public async submitOrder(order: Partial<KitchenOrder>): Promise<{ id: string; invoiceNumber?: string }> {
    // Guard: reject 0-item orders before dispatching (avoids HTTP 422 and
    // corrupt/empty payloads reaching the backend).
    const itemCount = Array.isArray(order.items) ? order.items.length : 0
    if (itemCount === 0) {
      console.warn('[Phoenix Sync] submitOrder blocked: order has 0 items.')
      return { id: order.id || `ORD-${Date.now()}` }
    }

    const orderId = order.id || `ORD-${Date.now()}`
    const preparedOrder = {
      ...order,
      id: orderId,
      timestamp: order.timestamp || Date.now(),
      created_at: order.createdAt || new Date().toLocaleTimeString(),
    }

    // Local-first optimistic update
    const orders = readLocal<KitchenOrder[]>('phoenix_orders', [])
    writeLocal('phoenix_orders', [preparedOrder as KitchenOrder, ...orders.filter((o) => o.id !== orderId)])

    if (preparedOrder.paymentStatus === 'Paid') {
      const invoices = readLocal<KitchenOrder[]>('phoenix_invoices', [])
      writeLocal('phoenix_invoices', [preparedOrder as KitchenOrder, ...invoices.filter((i) => i.id !== orderId)])
    }

    try {
      const result = await this.request<{ status: string; id: string; invoiceNumber?: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(preparedOrder),
      })
      return result
    } catch {
      console.warn('Order saved to local cache (offline).')
      return { id: orderId, invoiceNumber: preparedOrder.invoiceNumber }
    }
  }

  public async updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    const orders = readLocal<KitchenOrder[]>('phoenix_orders', [])
    const updated = orders.map((o) => (o.id === orderId ? { ...o, status } : o))
    writeLocal('phoenix_orders', updated)

    try {
      await this.request(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
    } catch {
      console.warn('Order status updated locally (offline).')
    }
  }

  // 3. Invoices
  public async getInvoices(): Promise<KitchenOrder[]> {
    try {
      const invoices = await this.request<KitchenOrder[]>('/api/invoices')
      writeLocal('phoenix_invoices', invoices)
      return invoices
    } catch {
      return readLocal<KitchenOrder[]>('phoenix_invoices', [])
    }
  }

  // 4. Menu & Inventory Stock
  public async getMenu(): Promise<Product[]> {
    try {
      const menu = await this.request<Product[]>('/api/menu')
      // Only overwrite local storage when the server actually has menu data.
      // An empty server response must NOT wipe an imported/local menu.
      if (menu && menu.length > 0) {
        writeLocal('phoenix_menu_products', menu)
        return menu
      }
      return readLocal<Product[]>('phoenix_menu_products', [])
    } catch {
      return readLocal<Product[]>('phoenix_menu_products', [])
    }
  }

  public async getInventory(): Promise<StockItem[]> {
    try {
      const stock = await this.request<StockItem[]>('/api/inventory')
      if (stock && stock.length > 0) {
        writeLocal('phoenix_inventory', stock)
        return stock
      }
      return readLocal<StockItem[]>('phoenix_inventory', [])
    } catch {
      return readLocal<StockItem[]>('phoenix_inventory', [])
    }
  }

  /** Push the full menu (with images, recipes, variants, dealItems) to the server. */
  public async saveMenuBulk(items: Product[]): Promise<void> {
    try {
      await this.request('/api/menu/bulk', {
        method: 'POST',
        body: JSON.stringify(items),
      })
    } catch {
      // Offline — the local menu is already saved; will sync later.
      console.warn('[Phoenix Sync] saveMenuBulk offline; menu kept locally.')
    }
  }

  public async saveInventoryBulk(items: StockItem[]): Promise<void> {
    writeLocal('phoenix_inventory', items)
    try {
      await this.request('/api/inventory/bulk', {
        method: 'POST',
        body: JSON.stringify(items),
      })
    } catch {
      console.warn('Inventory saved to local cache (offline).')
    }
  }

  // 5. Operating Expenses
  public async getExpenses(): Promise<ExpenseItem[]> {
    try {
      const expenses = await this.request<ExpenseItem[]>('/api/expenses')
      writeLocal('phoenix_expenses', expenses)
      return expenses
    } catch {
      return readLocal<ExpenseItem[]>('phoenix_expenses', [])
    }
  }

  public async createExpense(expense: Partial<ExpenseItem>): Promise<void> {
    const expId = expense.id || `EXP-${Date.now()}`
    const preparedExp = {
      ...expense,
      id: expId,
      timestamp: Date.now(),
      date: expense.date || new Date().toISOString().slice(0, 10),
    }

    const expenses = readLocal<ExpenseItem[]>('phoenix_expenses', [])
    writeLocal('phoenix_expenses', [preparedExp as ExpenseItem, ...expenses])

    try {
      await this.request('/api/expenses', {
        method: 'POST',
        body: JSON.stringify(preparedExp),
      })
    } catch {
      console.warn('Expense saved to local cache (offline).')
    }
  }

  // 5b. Shifts
  public async getActiveShift(): Promise<ShiftRecord | null> {
    try {
      return await this.request<ShiftRecord | null>('/api/shifts/active')
    } catch {
      return readLocal<ShiftRecord | null>('phoenix_active_shift', null)
    }
  }

  public async getShiftHistory(): Promise<ShiftRecord[]> {
    try {
      const history = await this.request<ShiftRecord[]>('/api/shifts/history')
      writeLocal('phoenix_shift_history', history)
      return history
    } catch {
      return readLocal<ShiftRecord[]>('phoenix_shift_history', [])
    }
  }

  public async openShift(payload: { openingFloat: number; staffName?: string }): Promise<ShiftRecord> {
    const record: ShiftRecord = {
      id: `shift-${Date.now()}`,
      opened: new Date().toISOString(),
      closed: '',
      staff: payload.staffName || 'Admin',
      sales: 0,
      orders: 0,
      expectedCash: payload.openingFloat,
      countedCash: 0,
      variance: 0,
      status: 'Open',
      movementsCount: 0,
    }
    writeLocal('phoenix_active_shift', record)
    try {
      return await this.request<ShiftRecord>('/api/shifts/open', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    } catch {
      return record
    }
  }

  public async closeShift(payload: {
    countedCash: number
    notes?: string
    staffName?: string
  }): Promise<ShiftRecord> {
    try {
      const result = await this.request<ShiftRecord>('/api/shifts/close', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      writeLocal('phoenix_active_shift', null)
      return result
    } catch {
      const active = readLocal<ShiftRecord | null>('phoenix_active_shift', null)
      const base: ShiftRecord = active || {
        id: `shift-${Date.now()}`,
        opened: new Date().toISOString(),
        closed: '',
        staff: payload.staffName || 'Admin',
        sales: 0,
        orders: 0,
        expectedCash: 0,
        countedCash: 0,
        variance: 0,
        status: 'Open',
        movementsCount: 0,
      }
      const closed: ShiftRecord = {
        ...base,
        closed: new Date().toISOString(),
        countedCash: payload.countedCash,
        variance: payload.countedCash - (base.expectedCash || 0),
        status: 'Closed',
      }
      writeLocal('phoenix_active_shift', null)
      return closed
    }
  }

  // 6. Direct Raw ESC/POS Thermal Printing (Port 9100)
  public async printRawThermal(
    content: string,
    printerIp?: string,
    drawerKick = false,
    cut = true
  ): Promise<boolean> {
    try {
      const res = await this.request<{ status: string }>('/api/print/raw', {
        method: 'POST',
        body: JSON.stringify({
          printerIp,
          content,
          drawerKick,
          cut,
        }),
      })
      return res.status === 'printed'
    } catch {
      return false
    }
  }

  // 7. PIN Authentication
  public async verifyPin(pin: string): Promise<{ success: boolean; user?: { id: string | number; name: string; role: string } }> {
    try {
      return await this.request('/api/auth/pin', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      })
    } catch {
      // Local fallback for offline master PIN
      if (pin === '1234' || pin === '9999') {
        return { success: true, user: { id: 'admin', name: 'Master Admin', role: 'Admin' } }
      }
      return { success: false }
    }
  }
}

// Global Singleton Instance
export const phoenixSync = new PhoenixSyncService()

// ─── UNIVERSAL REACT HOOK (`usePhoenixSync`) ──────────────────────────────────

export function usePhoenixSync() {
  const [isConnected, setIsConnected] = useState(phoenixSync.isConnected)
  const [serverUrl, setServerUrl] = useState(getServerBaseUrl())

  useEffect(() => {
    const unsub = phoenixSync.on('connection:changed', (data) => {
      const d = data as { connected: boolean }
      setIsConnected(d.connected)
      setServerUrl(getServerBaseUrl())
    })
    return () => {
      unsub()
    }
  }, [])

  const subscribe = useCallback((event: string, callback: (data: unknown) => void) => {
    return phoenixSync.on(event, callback)
  }, [])

  return {
    isConnected,
    serverUrl,
    subscribe,

    // Methods
    submitOrder: (order: Partial<KitchenOrder>) => phoenixSync.submitOrder(order),
    updateOrderStatus: (orderId: string, status: OrderStatus) => phoenixSync.updateOrderStatus(orderId, status),
    getOrders: (status?: OrderStatus) => phoenixSync.getOrders(status),
    getInvoices: () => phoenixSync.getInvoices(),
    getMenu: () => phoenixSync.getMenu(),
    saveMenu: (items: Product[]) => phoenixSync.saveMenuBulk(items),
    getInventory: () => phoenixSync.getInventory(),
    saveInventory: (items: StockItem[]) => phoenixSync.saveInventoryBulk(items),
    getExpenses: () => phoenixSync.getExpenses(),
    createExpense: (expense: Partial<ExpenseItem>) => phoenixSync.createExpense(expense),
    getActiveShift: () => phoenixSync.getActiveShift(),
    getShiftHistory: () => phoenixSync.getShiftHistory(),
    openShift: (payload: { openingFloat: number; staffName?: string }) => phoenixSync.openShift(payload),
    closeShift: (payload: { countedCash: number; notes?: string; staffName?: string }) =>
      phoenixSync.closeShift(payload),
    getProfile: () => phoenixSync.getProfile(),
    saveProfile: (p: Partial<BusinessProfile>) => phoenixSync.saveProfile(p),
    printRawThermal: (content: string, printerIp?: string, kick?: boolean, cut?: boolean) =>
      phoenixSync.printRawThermal(content, printerIp, kick, cut),
    verifyPin: (pin: string) => phoenixSync.verifyPin(pin),
  }
}

export default phoenixSync
