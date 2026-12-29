import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChefHat,
  ChevronDown,
  Clock3,
  Flame,
  LayoutGrid,
  LogOut,
  PanelsTopLeft,
  Receipt,
  Save,
  Settings,
  Truck,
  UserCog,
  Users,
  X
} from 'lucide-react'
import type {
  AppMode,
  BusinessProfile,
  CartItem,
  Invoice,
  KitchenOrder,
  Page,
  Product,
  StaffMember,
  StockItem,
} from './lib/data'
import { buildInvoiceNumber, initialOrders, initialStock, products } from './lib/data'
import { STORAGE_KEYS, readStorage, writeStorage } from './lib/storage'
import { ReceiptModal } from './components/UI'
import { POSTerminal } from './pages/POS'
import { KitchenPage } from './pages/Kitchen'
import { InventoryPage } from './pages/Inventory'
import { ReportsPage } from './pages/Reports'
import { ExpensesPage } from './pages/Expenses'
import { TablesPage } from './pages/Tables'
import { Onboarding } from './pages/Onboarding'
import { StaffPage, StaffPinModal } from './pages/Staff'
import { ShiftsPage } from './pages/Shifts'
import { InvoicesPage } from './pages/Invoices'
import { SettingsPage } from './pages/Settings'
import { PaymentModal } from './components/PaymentModal'
import { ModeSelector } from './components/ModeSelector'
import { LoginPage } from './pages/Login'

type NavItem = { id: Page; label: string; icon: LucideIcon }

interface Notification {
  id: string
  type: 'stock' | 'order' | 'shift' | 'system'
  message: string
  page: Page
  timestamp: number
  read: boolean
}

interface ShiftSession {
  id: string
  openedAt: number
  closedAt?: number
  staffName: string
  openingFloat: number
  closingCash?: number
  notes?: string
}

interface RegisterSettings {
  name: string
  defaultTax: number
  defaultDiscount: number
  receiptPaper: '58mm' | '80mm'
  autoKitchenPrint: boolean
  requireGuestCount: boolean
  lowStockThreshold: number
}

interface ActiveSession {
  loggedIn: boolean
  staffId: number | string
  timestamp: number
}

const NAV_ITEMS: NavItem[] = [
  { id: 'pos',       label: 'POS Terminal',         icon: LayoutGrid    },
  { id: 'tables',    label: 'Table Management',     icon: PanelsTopLeft },
  { id: 'kitchen',   label: 'Kitchen Display',      icon: ChefHat       },
  { id: 'inventory', label: 'Inventory & Menu',     icon: Boxes         },
  { id: 'invoices',  label: 'Invoice Records',      icon: Receipt       },
  { id: 'reports',   label: 'Daily Reports',        icon: BarChart3     },
  { id: 'expenses',  label: 'Expenses & Suppliers', icon: Truck         },
  { id: 'staff',     label: 'Staff & Access',       icon: Users         },
  { id: 'shifts',    label: 'Shift Management',     icon: Clock3        },
  { id: 'settings',  label: 'Company & Backup',     icon: Settings      },
]

const DEFAULT_SETTINGS: RegisterSettings = {
  name:               'Front Counter',
  defaultTax:         8,
  defaultDiscount:    0,
  receiptPaper:       '80mm',
  autoKitchenPrint:   false,
  requireGuestCount:  false,
  lowStockThreshold:  10,
}

const DEFAULT_STAFF: StaffMember = {
  id:          1,
  name:        'Admin',
  role:        'Admin',
  pin:         '1234',
  active:      true,
  permissions: ['pos', 'tables', 'kitchen', 'inventory', 'invoices', 'reports', 'expenses', 'staff', 'shifts', 'settings'],
  color:       'bg-[#173b35] text-white',
}

const SESSION_TIMEOUT = 8 * 60 * 60 * 1000 // 8 hours

// ─── Notification Factory ─────────────────────────────────────────────────────

function buildNotifications(
  stock:    StockItem[],
  orders:   KitchenOrder[],
  settings: RegisterSettings,
): Notification[] {
  const notes: Notification[] = []

  stock
    .filter(item => item.stock < (item.par * (settings.lowStockThreshold / 100)))
    .forEach(item =>
      notes.push({
        id:        `stock-${item.id}`,
        type:      'stock',
        message:   `${item.name} is below par level (${item.stock} ${item.unit} remaining)`,
        page:      'inventory',
        timestamp: Date.now(),
        read:      false,
      })
    )

  orders
    .filter(o => o.status === 'Ready' && !o.servedAt)
    .forEach(o =>
      notes.push({
        id:        `order-${o.id}`,
        type:      'order',
        message:   `${o.id} is ready to serve (${o.table})`,
        page:      'kitchen',
        timestamp: Date.now(),
        read:      false,
      })
    )

  return notes
}

// ─── Application Shell ────────────────────────────────────────────────────────

export default function PhoenixApp() {

  // ── Persisted State ─────────────────────────────────────────────────────────

  const [business, setBusiness] = useState<BusinessProfile | null>(() =>
    readStorage<BusinessProfile | null>(STORAGE_KEYS.PROFILE, null, STORAGE_KEYS.PROFILE_LEGACY)
  )

  const [settings, setSettings] = useState<RegisterSettings>(() =>
    readStorage<RegisterSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS, STORAGE_KEYS.SETTINGS_LEGACY)
  )

  const [menuProducts, setMenuProducts] = useState<Product[]>(() =>
    readStorage<Product[]>(STORAGE_KEYS.MENU, products, STORAGE_KEYS.MENU_LEGACY)
  )

  const [orders, setOrders] = useState<KitchenOrder[]>(() =>
    readStorage<KitchenOrder[]>(STORAGE_KEYS.ORDERS, initialOrders, STORAGE_KEYS.ORDERS_LEGACY)
  )

  const [stock, setStock] = useState<StockItem[]>(() =>
    readStorage<StockItem[]>(STORAGE_KEYS.INVENTORY, initialStock, STORAGE_KEYS.INVENTORY_LEGACY)
  )

  const [staff, setStaff] = useState<StaffMember[]>(() => {
    const saved = readStorage<StaffMember[] | null>(STORAGE_KEYS.STAFF, null, STORAGE_KEYS.STAFF_LEGACY)
    if (saved?.length) return saved
    const profile = readStorage<BusinessProfile | null>(STORAGE_KEYS.PROFILE, null, STORAGE_KEYS.PROFILE_LEGACY)
    return [{
      ...DEFAULT_STAFF,
      name: profile?.ownerName ?? DEFAULT_STAFF.name,
      pin:  profile?.staffPin  ?? DEFAULT_STAFF.pin,
    }]
  })

  const [shiftOpen, setShiftOpen] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.SHIFT_OPEN, false, STORAGE_KEYS.SHIFT_OPEN_LEGACY)
  )

  const [shiftHistory, setShiftHistory] = useState<ShiftSession[]>(() =>
    readStorage<ShiftSession[]>(STORAGE_KEYS.SHIFT_HISTORY, [], STORAGE_KEYS.SHIFT_HISTORY_LEGACY)
  )

  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(() =>
    new Set(readStorage<string[]>(STORAGE_KEYS.NOTIFICATIONS, [], STORAGE_KEYS.NOTIFICATIONS_LEGACY))
  )

  // ── Login / Session State ───────────────────────────────────────────────────

  const [loggedIn, setLoggedIn] = useState<boolean>(() => {
    const session = readStorage<ActiveSession | null>(STORAGE_KEYS.ACTIVE_SESSION, null, STORAGE_KEYS.ACTIVE_SESSION_LEGACY)
    if (!session?.loggedIn) return false
    if (Date.now() - session.timestamp > SESSION_TIMEOUT) return false
    return true
  })

  const [activeStaffId, setActiveStaffId] = useState<number | string>(() => {
    const session = readStorage<ActiveSession | null>(STORAGE_KEYS.ACTIVE_SESSION, null, STORAGE_KEYS.ACTIVE_SESSION_LEGACY)
    return session?.staffId ?? (staff[0]?.id ?? 1)
  })

  // ── App Mode (simple | default) — chosen on first open, persisted ───────────
  const [appMode, setAppMode] = useState<AppMode | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.APP_MODE)
      if (raw === 'simple' || raw === 'default') return raw as AppMode
    } catch {
      /* ignore */
    }
    return null
  })

  const applyAppMode = useCallback((mode: AppMode) => {
    try {
      localStorage.setItem(STORAGE_KEYS.APP_MODE, mode)
    } catch {
      /* ignore */
    }
    setAppMode(mode)
  }, [])

  // Simple mode restricts navigation to: POS, Menu, Invoices, Reports, Expenses
  const isSimpleMode = appMode === 'simple'

  // ── Session State (Not Persisted) ───────────────────────────────────────────

  const [page,               setPage]               = useState<Page>('pos')
  const [cart,               setCart]               = useState<CartItem[]>([])
  const [tax,                setTax]                = useState(settings.defaultTax)
  const [discount,           setDiscount]           = useState(settings.defaultDiscount)
  const [prevDefaultTax,     setPrevDefaultTax]     = useState(settings.defaultTax)
  const [prevDefaultDiscount, setPrevDefaultDiscount] = useState(settings.defaultDiscount)
  // Adjust local tax/discount when the stored default changes (render-time reset,
  // avoids a setState-in-effect cascade).
  if (settings.defaultTax !== prevDefaultTax) {
    setPrevDefaultTax(settings.defaultTax)
    setTax(settings.defaultTax)
  }
  if (settings.defaultDiscount !== prevDefaultDiscount) {
    setPrevDefaultDiscount(settings.defaultDiscount)
    setDiscount(settings.defaultDiscount)
  }
  const [posTable,           setPosTable]           = useState('Pickup')
  const [posGuests,          setPosGuests]          = useState(1)
  const [toast,              setToast]              = useState('')
  const [receiptOrder,       setReceiptOrder]       = useState<KitchenOrder | null>(null)
  const [paymentOrder,       setPaymentOrder]       = useState<KitchenOrder | null>(null)
  const [profileOpen,        setProfileOpen]        = useState(false)
  const [notificationsOpen, setNotificationsOpen]  = useState(false)
  const [settingsOpen,       setSettingsOpen]       = useState(false)
  const [switchTarget,       setSwitchTarget]       = useState<StaffMember | null>(null)
  const [draftSettings,      setDraftSettings]      = useState<RegisterSettings>(settings)

  const toastTimer   = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastActivity = useRef<number>(0)

  // ── Derived Values ──────────────────────────────────────────────────────────

  const activeStaff = useMemo(
    () => staff.find(m => m.id === activeStaffId) ?? staff[0] ?? DEFAULT_STAFF,
    [staff, activeStaffId]
  )

  const visibleNavItems = useMemo(() => {
    const items = NAV_ITEMS.filter(item => activeStaff.permissions.includes(item.id))
    if (!isSimpleMode) return items
    // Simple mode: POS, Menu (inventory→menu-only), Invoices, Reports, Expenses,
    // plus a light Company page (profile/logo only — backup & printers hidden).
    return items.filter(item =>
      ['pos', 'inventory', 'invoices', 'reports', 'expenses', 'settings'].includes(item.id)
    )
  }, [activeStaff, isSimpleMode])

  const tableOptions: string[] = (() => {
    const saved = readStorage<Array<{ name: string }>>(STORAGE_KEYS.TABLES, [], STORAGE_KEYS.TABLES_LEGACY)
    const customNames = saved.map(t => t.name).filter(Boolean)
    if (customNames.length === 0) {
      return ['T-1', 'T-2', 'T-3', 'T-4', 'T-5', 'T-6', 'T-7', 'T-8', 'Pickup', 'Delivery']
    }
    return [...customNames, 'Pickup', 'Delivery']
  })()

  const subtotal = useMemo(() => cart.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0), [cart])
  
  const grandTotal = useMemo(() => {
    if (cart.length === 0) return 0
    return Math.max(0, subtotal + subtotal * (tax / 100) - subtotal * (discount / 100))
  }, [cart.length, subtotal, tax, discount])

  const notifications = useMemo(
    () =>
      buildNotifications(stock, orders, settings)
        .filter(n => !(isSimpleMode && n.type === 'stock'))
        .map(n => ({
          ...n,
          read: readNotificationIds.has(n.id),
        })),
    [stock, orders, settings, readNotificationIds, isSimpleMode]
  )

  const unreadCount = notifications.filter(n => !n.read).length

  const todayLabel = useMemo(
    () => new Intl.DateTimeFormat(undefined, {
      weekday: 'long', day: 'numeric', month: 'long',
    }).format(new Date()),
    []
  )

  const activeKitchenCount = useMemo(
    () => orders.filter(o => !o.servedAt && o.status !== 'Served').length,
    [orders]
  )

  // ── Persistence Side-Effects ────────────────────────────────────────────────

  useEffect(() => { writeStorage(STORAGE_KEYS.STAFF, staff, STORAGE_KEYS.STAFF_LEGACY) }, [staff])
  useEffect(() => { writeStorage(STORAGE_KEYS.MENU, menuProducts, STORAGE_KEYS.MENU_LEGACY) }, [menuProducts])
  useEffect(() => { writeStorage(STORAGE_KEYS.ORDERS, orders, STORAGE_KEYS.ORDERS_LEGACY) }, [orders])
  useEffect(() => { writeStorage(STORAGE_KEYS.INVENTORY, stock, STORAGE_KEYS.INVENTORY_LEGACY) }, [stock])
  useEffect(() => { writeStorage(STORAGE_KEYS.SHIFT_OPEN, shiftOpen, STORAGE_KEYS.SHIFT_OPEN_LEGACY) }, [shiftOpen])
  useEffect(() => { writeStorage(STORAGE_KEYS.SHIFT_HISTORY, shiftHistory, STORAGE_KEYS.SHIFT_HISTORY_LEGACY) }, [shiftHistory])
  useEffect(() => { writeStorage(STORAGE_KEYS.SETTINGS, settings, STORAGE_KEYS.SETTINGS_LEGACY) }, [settings])
  useEffect(() => {
    writeStorage(STORAGE_KEYS.NOTIFICATIONS, [...readNotificationIds], STORAGE_KEYS.NOTIFICATIONS_LEGACY)
  }, [readNotificationIds])

  useEffect(() => {
    writeStorage<ActiveSession>(STORAGE_KEYS.ACTIVE_SESSION, {
      loggedIn,
      staffId:   activeStaffId,
      timestamp: Date.now(),
    }, STORAGE_KEYS.ACTIVE_SESSION_LEGACY)
  }, [loggedIn, activeStaffId])

  // ── Multi-Tab / LAN Storage Sync (Loop Protected) ───────────────────────────

  useEffect(() => {
    const handleStorageSync = (event: Event) => {
      const customKey = (event as CustomEvent)?.detail?.key

      if (!customKey || customKey === STORAGE_KEYS.PROFILE) {
        const refreshed = readStorage<BusinessProfile | null>(STORAGE_KEYS.PROFILE, null, STORAGE_KEYS.PROFILE_LEGACY)
        setBusiness(prev => JSON.stringify(prev) !== JSON.stringify(refreshed) ? refreshed : prev)
      }
      if (!customKey || customKey === STORAGE_KEYS.INVENTORY) {
        const refreshed = readStorage<StockItem[]>(STORAGE_KEYS.INVENTORY, initialStock, STORAGE_KEYS.INVENTORY_LEGACY)
        setStock(prev => JSON.stringify(prev) !== JSON.stringify(refreshed) ? refreshed : prev)
      }
      if (!customKey || customKey === STORAGE_KEYS.MENU) {
        const refreshed = readStorage<Product[]>(STORAGE_KEYS.MENU, products, STORAGE_KEYS.MENU_LEGACY)
        setMenuProducts(prev => JSON.stringify(prev) !== JSON.stringify(refreshed) ? refreshed : prev)
      }
      if (!customKey || customKey === STORAGE_KEYS.ORDERS) {
        const refreshed = readStorage<KitchenOrder[]>(STORAGE_KEYS.ORDERS, initialOrders, STORAGE_KEYS.ORDERS_LEGACY)
        setOrders(prev => JSON.stringify(prev) !== JSON.stringify(refreshed) ? refreshed : prev)
      }
    }

    window.addEventListener('storage', handleStorageSync)
    window.addEventListener('phoenix:database-updated', handleStorageSync)

    return () => {
      window.removeEventListener('storage', handleStorageSync)
      window.removeEventListener('phoenix:database-updated', handleStorageSync)
    }
  }, [])

  // Close dropdown on outside click
  useEffect(() => {
    if (!profileOpen && !notificationsOpen) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('[data-dropdown]')) {
        setProfileOpen(false)
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [profileOpen, notificationsOpen])

  // ── Toast System ────────────────────────────────────────────────────────────

  const notify = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2800)
  }, [])

  // ── Inactivity Timeout ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!loggedIn) return

    lastActivity.current = Date.now()
    const trackActivity = () => { lastActivity.current = Date.now() }

    const checkTimeout = setInterval(() => {
      if (Date.now() - lastActivity.current > SESSION_TIMEOUT) {
        setLoggedIn(false)
        setCart([])
        notify('Session expired due to inactivity. Please sign in again.')
      }
    }, 60_000)

    window.addEventListener('mousemove',  trackActivity)
    window.addEventListener('keydown',    trackActivity)
    window.addEventListener('touchstart', trackActivity)

    return () => {
      clearInterval(checkTimeout)
      window.removeEventListener('mousemove',  trackActivity)
      window.removeEventListener('keydown',    trackActivity)
      window.removeEventListener('touchstart', trackActivity)
    }
  }, [loggedIn, notify])

  // ── Actions ─────────────────────────────────────────────────────────────────

  const completeOnboarding = useCallback((profile: BusinessProfile) => {
    writeStorage(STORAGE_KEYS.PROFILE, profile, STORAGE_KEYS.PROFILE_LEGACY)
    const owner: StaffMember = {
      ...DEFAULT_STAFF,
      name: profile.ownerName,
      pin:  profile.staffPin,
    }
    writeStorage(STORAGE_KEYS.STAFF, [owner], STORAGE_KEYS.STAFF_LEGACY)
    setStaff([owner])
    setActiveStaffId(owner.id)
    setBusiness(profile)
    setLoggedIn(false)
  }, [])

  const handleLogin = useCallback((member: StaffMember) => {
    setActiveStaffId(member.id)
    setLoggedIn(true)
    lastActivity.current = Date.now()
    const firstPage = (member.permissions[0] as Page) ?? 'pos'
    setPage(firstPage)
    setCart([])
    setDiscount(settings.defaultDiscount)
    notify(`Welcome, ${member.name}`)
  }, [settings.defaultDiscount, notify])

  const handleLogout = useCallback(() => {
    setLoggedIn(false)
    setCart([])
    setProfileOpen(false)
    setNotificationsOpen(false)
    setSettingsOpen(false)
    writeStorage<ActiveSession>(STORAGE_KEYS.ACTIVE_SESSION, {
      loggedIn:  false,
      staffId:   activeStaffId,
      timestamp: Date.now(),
    }, STORAGE_KEYS.ACTIVE_SESSION_LEGACY)
    notify('Signed out successfully')
  }, [activeStaffId, notify])

  // Cart Management
  const addProduct = useCallback((product: Product) => {
    setCart(cur => {
      const existing = cur.find(i => i.id === product.id)
      return existing
        ? cur.map(i => i.id === product.id ? { ...i, qty: i.qty + 1 } : i)
        : [...cur, { ...product, qty: 1 }]
    })
  }, [])

  const updateQty = useCallback((id: number | string, delta: number) => {
    setCart(cur =>
      cur
        .map(i => i.id === id ? { ...i, qty: i.qty + delta } : i)
        .filter(i => i.qty > 0)
    )
  }, [])

  const clearCart = useCallback(() => {
    setCart([])
    setDiscount(settings.defaultDiscount)
  }, [settings.defaultDiscount])

  // ── Kitchen Order Transfer ──────────────────────────────────────────────────

  const transferToKitchen = useCallback(() => {
    if (!cart.length) return notify('Add at least one item to the order')
    if (!shiftOpen && !isSimpleMode) return notify('Open the register shift before placing an order')

    const maxId = orders.reduce((max, o) => {
      const num = Number(o.id.replace(/\D/g, ''))
      return Number.isNaN(num) ? max : Math.max(max, num)
    }, 1000)

    const taxAmount      = subtotal * (tax / 100)
    const discountAmount = subtotal * (discount / 100)

    // Automatically detect source from POS table/type selection
    const orderSource = posTable === 'Delivery' ? 'Delivery' : (posTable === 'Pickup' ? 'Takeaway' : 'Dine in')

    const now = Date.now()
    const newOrder: KitchenOrder = {
      id:            `K-${maxId + 1}`,
      table:         posTable,
      source:        orderSource,
      serviceType:   orderSource,
      placed:        new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt:     now,
      timestamp:     now,
      elapsed:       0,
      status:        'Queued',
      subtotal,
      taxRate:       tax,
      taxAmount,
      tax,
      discountRate:  discount,
      discountAmount,
      discount,
      total:         grandTotal,
      paymentStatus: 'Unpaid',
      cashier:       activeStaff.name,
      server:        activeStaff.name,
      items: cart.map(i => ({
        productId: i.baseProductId ?? i.id,
        name:      i.name,
        qty:       i.qty,
        unitPrice: i.price,
        note:      i.note,
        station:   i.station,
        variantName: i.variantName,
        category:  i.category,
        completed: false,
      })),
    }

    // Deduct stock resiliently
    setStock(cur =>
      cur.map(stockItem => {
        let used = 0
        cart.forEach(cartItem => {
          if (!cartItem.recipe) return
          cartItem.recipe.forEach(ingredient => {
            const ingredientId = ingredient.stockId ?? ingredient.ingredientId
            if (
              ingredientId === stockItem.id ||
              (ingredient.stockName && ingredient.stockName.trim().toLowerCase() === stockItem.name.trim().toLowerCase()) ||
              (ingredient.name && ingredient.name.trim().toLowerCase() === stockItem.name.trim().toLowerCase())
            ) {
              used += (ingredient.quantity || 0) * (cartItem.qty || 1)
            }
          })
        })
        return used > 0
          ? { ...stockItem, stock: Math.max(0, Number((stockItem.stock - used).toFixed(3))) }
          : stockItem
      })
    )

    setOrders(cur => [newOrder, ...cur])
    clearCart()
    notify(`${newOrder.id} dispatched to kitchen (${orderSource})`)
  }, [cart, shiftOpen, orders, subtotal, tax, discount, grandTotal, posTable, activeStaff.name, clearCart, notify, isSimpleMode])

  // Shift Management
  const handleShiftToggle = useCallback((open: boolean, float = 0, closingCash?: number, notes?: string) => {
    if (open) {
      const session: ShiftSession = {
        id:           `shift-${Date.now()}`,
        openedAt:     Date.now(),
        staffName:    activeStaff.name,
        openingFloat: float,
      }
      setShiftHistory(h => [session, ...h])
      setShiftOpen(true)
      notify(`Shift opened by ${activeStaff.name}`)
    } else {
      setShiftHistory(h =>
        h.map((s, idx) =>
          idx === 0 && !s.closedAt
            ? { ...s, closedAt: Date.now(), closingCash, notes }
            : s
        )
      )
      setShiftOpen(false)
      notify(`Shift closed by ${activeStaff.name}`)
    }
  }, [activeStaff.name, notify])

  // ── Bill Settlement & Auto-Invoice Recording ────────────────────────────────

  const handlePaymentConfirmed = useCallback((paidOrder: KitchenOrder) => {
    const completedOrder: KitchenOrder = {
      ...paidOrder,
      paymentStatus: 'Paid',
      paidAt:        Date.now(),
      cashier:       activeStaff.name,
      status:        paidOrder.status === 'Ready' || paidOrder.status === 'Served' ? 'Served' : paidOrder.status,
    }

    // 1. Update live order queue
    setOrders(cur => cur.map(o => o.id === completedOrder.id ? completedOrder : o))

    // 2. Automatically record sequential invoice (max+1, never reuses numbers)
    const savedInvoices = readStorage<Invoice[]>(STORAGE_KEYS.INVOICES, [], STORAGE_KEYS.INVOICES_LEGACY)
    const invoiceNum = buildInvoiceNumber(savedInvoices)

    const newInvoice: Invoice = {
      id:             invoiceNum,
      orderId:        completedOrder.id,
      invoiceNumber:  invoiceNum,
      createdAt:      Date.now(),
      date:           new Date().toLocaleDateString(),
      time:           new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      table:          completedOrder.table || 'Pickup',
      source:         completedOrder.source || 'Takeaway',
      cashier:        activeStaff.name,
      customerName:   completedOrder.table !== 'Pickup' && completedOrder.table !== 'Delivery' ? `Table ${completedOrder.table}` : `${completedOrder.source || 'Counter'} Customer`,
      subtotal:       completedOrder.subtotal,
      taxRate:        completedOrder.taxRate || 0,
      taxAmount:      completedOrder.taxAmount || 0,
      discountRate:   completedOrder.discountRate || 0,
      discountAmount: completedOrder.discountAmount || 0,
      total:          completedOrder.total,
      amountTendered: completedOrder.total,
      changeAmount:   0,
      paymentMethod:  completedOrder.paymentMethod || 'Cash',
      status:         'Paid',
      items: completedOrder.items.map(item => ({
        productId:  item.productId,
        name:       item.name,
        qty:        item.qty,
        unitPrice:  item.unitPrice ?? 0,
        totalPrice: (item.unitPrice ?? 0) * item.qty,
        note:       item.note,
      })),
    }

    writeStorage(
      STORAGE_KEYS.INVOICES,
      [newInvoice, ...savedInvoices.filter(i => i.orderId !== completedOrder.id)],
      STORAGE_KEYS.INVOICES_LEGACY
    )

    // 3. Update product sales counts
    setMenuProducts(cur =>
      cur.map(product => {
        const soldQty = completedOrder.items
          .filter(i => i.productId === product.id)
          .reduce((s, i) => s + i.qty, 0)
        return soldQty > 0 ? { ...product, sold: (product.sold ?? 0) + soldQty } : product
      })
    )

    setPaymentOrder(null)
    setReceiptOrder(completedOrder)
    notify(`${completedOrder.paymentMethod || 'Cash'} payment confirmed • ${newInvoice.invoiceNumber} recorded`)
  }, [activeStaff.name, notify])

  // Notifications
  const markNotificationRead = useCallback((id: string, targetPage: Page) => {
    setReadNotificationIds(prev => new Set([...prev, id]))
    setNotificationsOpen(false)
    setPage(targetPage)
  }, [])

  const markAllRead = useCallback(() => {
    setReadNotificationIds(prev => new Set([...prev, ...notifications.map(n => n.id)]))
  }, [notifications])

  // Settings
  const saveSettings = useCallback(() => {
    setSettings(draftSettings)
    setSettingsOpen(false)
    notify(`${draftSettings.name} settings saved`)
  }, [draftSettings, notify])

  const handleStaffSwitchSuccess = useCallback(() => {
    if (!switchTarget) return
    const firstPage = (switchTarget.permissions[0] as Page) ?? 'pos'
    setActiveStaffId(switchTarget.id)
    setPage(firstPage)
    setSwitchTarget(null)
    lastActivity.current = Date.now()
    notify(`${switchTarget.name} signed in (${switchTarget.role})`)
  }, [switchTarget, notify])

  const resetBusiness = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.PROFILE)
    localStorage.removeItem(STORAGE_KEYS.PROFILE_LEGACY)
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION)
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION_LEGACY)
    setSettingsOpen(false)
    setLoggedIn(false)
    setBusiness(null)
  }, [])

  // ── Gate 0: First-open Mode Selection ──────────────────────────────────────

  if (!appMode) return <ModeSelector onSelect={applyAppMode} />

  // ── Gate 1: Onboarding ──────────────────────────────────────────────────────

  if (!business) return <Onboarding onComplete={completeOnboarding} />

  // ── Gate 2: Login ───────────────────────────────────────────────────────────

  if (!loggedIn) {
    return (
      <>
        <LoginPage
          business={business}
          staff={staff}
          onLogin={handleLogin}
        />
        {toast && (
          <div className="fixed bottom-8 left-1/2 z-[110] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#173b35] px-5 py-3 text-xs font-bold text-white shadow-2xl">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-[#62c794]">
              <Check size={12} />
            </span>
            {toast}
          </div>
        )}
      </>
    )
  }

  // ── Page Titles ─────────────────────────────────────────────────────────────

  const PAGE_META: Record<Page, { title: string; eyebrow: string }> = {
    pos:       { title: 'Point of Sale',               eyebrow: `${todayLabel}  •  ${shiftOpen ? 'Shift open' : 'Shift closed'}` },
    tables:    { title: 'Table Management',             eyebrow: `${todayLabel}  •  Live floor plan` },
    kitchen:   { title: 'Kitchen Display',              eyebrow: 'Live order workflow' },
    inventory: { title: isSimpleMode ? 'Menu' : 'Inventory & Menu', eyebrow: isSimpleMode ? 'Dishes, deals & extras' : 'Smart stock mapping enabled' },
    invoices:  { title: 'Invoice Records',              eyebrow: `${todayLabel}  •  Receipt archive & reprints` },
    reports:   { title: 'Daily Reports',                eyebrow: `${todayLabel}  •  Paid transactions` },
    expenses:  { title: 'Expenses & Suppliers',         eyebrow: 'Purchasing & operations' },
    staff:     { title: 'Staff & Access',               eyebrow: 'Role-based workspace permissions' },
    shifts:    { title: 'Shift Management',             eyebrow: `${shiftOpen ? 'Live register' : 'Register closed'}  •  Cash reconciliation` },
    settings:  { title: isSimpleMode ? 'Company' : 'Company & Backup Settings',     eyebrow: isSimpleMode ? 'Business identity & invoice logo' : 'Restaurant profile, receipt branding & JSON data backup' },
  }

  // ── Router ──────────────────────────────────────────────────────────────────

  const content = (() => {
    switch (page) {
      case 'pos':
        return (
          <POSTerminal
            menuProducts={menuProducts}
            tableOptions={tableOptions}
            cart={cart}
            tax={tax}
            discount={discount}
            subtotal={subtotal}
            grandTotal={grandTotal}
            orders={orders}
            selectedTable={tableOptions.includes(posTable) ? posTable : 'Pickup'}
            guests={posGuests}
            onTable={setPosTable}
            onGuests={setPosGuests}
            onAdd={addProduct}
            onQty={updateQty}
            onUpdateCartItem={(id, updater) =>
              setCart((cur) => cur.map((item) => (item.id === id ? updater(item) : item)))
            }
            onSetCart={setCart}
            onTax={setTax}
            onDiscount={setDiscount}
            onTransfer={transferToKitchen}
            onReceipt={setPaymentOrder}
            notify={notify}
          />
        )
      case 'tables':
        return (
          <TablesPage
            staffName={activeStaff.name}
            orders={orders}
            notify={notify}
            onOpenPOS={(table, guests) => {
              setPosTable(table)
              setPosGuests(guests)
              setPage('pos')
            }}
          />
        )
      case 'kitchen':
        return <KitchenPage orders={orders} setOrders={setOrders} notify={notify} />
      case 'inventory':
        return (
          <InventoryPage
            stock={stock}
            setStock={setStock}
            menuProducts={menuProducts}
            setMenuProducts={setMenuProducts}
            notify={notify}
            menuOnly={isSimpleMode}
          />
        )
      case 'invoices':
        return (
          <InvoicesPage
            orders={orders}
            setOrders={setOrders}
            staffName={activeStaff.name}
            notify={notify}
          />
        )
      case 'reports':
        return (
          <ReportsPage
            notify={notify}
            orders={orders}
            menuProducts={menuProducts}
            stock={stock}
          />
        )
      case 'expenses':
        return <ExpensesPage notify={notify} hideSuppliers={isSimpleMode} />
      case 'staff':
        return (
          <StaffPage
            staff={staff}
            setStaff={setStaff}
            activeStaffId={activeStaffId}
            onSwitch={setSwitchTarget}
            notify={notify}
          />
        )
      case 'shifts':
        return (
          <ShiftsPage
            shiftOpen={shiftOpen}
            setShiftOpen={(open) => handleShiftToggle(open)}
            staffName={activeStaff.name}
            orders={orders}
            staff={staff}
            notify={notify}
          />
        )
      case 'settings':
        return (
          <SettingsPage
            orders={orders}
            setOrders={setOrders}
            menuProducts={menuProducts}
            setMenuProducts={setMenuProducts}
            notify={notify}
            simpleProfileOnly={isSimpleMode}
          />
        )
    }
  })()

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#f3f6f4] text-[#172624]">

      {/* ── Sidebar ─────────────────────────────────────────────────────────── */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col bg-[#102825] text-white lg:flex">

        {/* Logo */}
        <div className="flex h-[84px] items-center gap-3 border-b border-white/8 px-6">
          {business.logo
            ? <img src={business.logo} alt={`${business.companyName} logo`} className="h-10 w-10 rounded-[14px] bg-white object-contain p-1" />
            : <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#f36b2b] shadow-[0_8px_22px_rgba(243,107,43,.3)]">
                <Flame size={22} fill="currentColor" />
              </div>
          }
          <div className="min-w-0">
            <p className="truncate text-[15px] font-extrabold tracking-tight">{business.companyName}</p>
            <p className="-mt-0.5 truncate text-[8px] font-semibold uppercase tracking-[.16em] text-white/42">
              {business.restaurantType}
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-6">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-white/30">
            {activeStaff.role} workspace
          </p>
          {visibleNavItems.map(item => {
            const Icon = item.icon
            const isActive = page === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-semibold transition ${
                  isActive
                    ? 'bg-white text-[#17312d] shadow-lg shadow-black/10'
                    : 'text-white/58 hover:bg-white/7 hover:text-white'
                }`}
              >
                <Icon size={18} className={isActive ? 'text-[#ec6428]' : 'text-white/45 group-hover:text-white'} />
                {item.label}
                {item.id === 'kitchen' && activeKitchenCount > 0 && (
                  <span className="ml-auto rounded-full bg-[#f36b2b] px-2 py-0.5 text-[10px] text-white">
                    {activeKitchenCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Shift status card (hidden in simple mode — no shift module) */}
        {!isSimpleMode && (
        <div className="m-3 rounded-2xl border border-white/8 bg-white/5 p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${shiftOpen ? 'bg-[#6bd29d]' : 'bg-[#ed755e]'}`} />
            <span className="text-xs font-bold">{shiftOpen ? 'Register online' : 'Shift closed'}</span>
          </div>
          <p className="text-[10px] font-bold text-white/65">{activeStaff.name}</p>
          <p className="mt-1 text-[9px] text-white/35">
            {activeStaff.role} mode · {activeStaff.permissions.length} pages
          </p>
        </div>
        )}
      </aside>

      {/* ── Main Shell ──────────────────────────────────────────────────────── */}
      {/* Main content — bottom padding on mobile clears the fixed bottom nav */}
      <div className="min-h-screen pb-24 lg:ml-[232px] lg:pb-0">

        {/* Header */}
        <header className="sticky top-0 z-30 flex h-[84px] items-center justify-between border-b border-[#dfe6e2] bg-[#f3f6f4]/92 px-4 backdrop-blur-xl sm:px-7">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#79908b]">
              {PAGE_META[page]?.eyebrow}
            </p>
            <h1 className="mt-1 text-xl font-extrabold tracking-[-.03em] text-[#142824] sm:text-[24px]">
              {PAGE_META[page]?.title}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">

            {/* Shift Pill (hidden in simple mode — no shift module) */}
            {!isSimpleMode && (
            <button
              type="button"
              onClick={() =>
                activeStaff.permissions.includes('shifts')
                  ? setPage('shifts')
                  : notify('Shift access is not enabled for this role')
              }
              className={`hidden items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold md:flex ${
                shiftOpen
                  ? 'border-[#dbe4df] bg-white text-[#376158]'
                  : 'border-[#f0c4b2] bg-[#fff0e8] text-[#c95728]'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${shiftOpen ? 'bg-[#40b77a]' : 'bg-[#e16338]'}`} />
              {shiftOpen ? 'Shift open' : 'Shift closed'}
              <span className="font-medium opacity-55">Manage</span>
            </button>
            )}

            {/* Notifications */}
            <div className="relative" data-dropdown>
              <button
                type="button"
                onClick={() => { setNotificationsOpen(o => !o); setProfileOpen(false) }}
                className="relative grid h-10 w-10 place-items-center rounded-full border border-[#dbe4df] bg-white text-[#516b65] transition hover:border-[#f36b2b] hover:text-[#f36b2b]"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#f36b2b] ring-2 ring-white" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-12 w-72 rounded-2xl border border-[#dfe6e2] bg-white p-3 shadow-xl">
                  <div className="mb-2 flex items-center justify-between">
                    <b className="text-[11px]">
                      Notifications
                      {unreadCount > 0 && (
                        <span className="ml-1 rounded-full bg-[#f36b2b] px-1.5 py-0.5 text-[8px] text-white">
                          {unreadCount}
                        </span>
                      )}
                    </b>
                    <div className="flex gap-2">
                      {unreadCount > 0 && (
                        <button type="button" onClick={markAllRead} className="text-[8px] font-bold text-[#79908b]">
                          Mark all read
                        </button>
                      )}
                      <button type="button" onClick={() => setNotificationsOpen(false)} className="text-[8px] font-bold text-[#ec6428]">
                        Close
                      </button>
                    </div>
                  </div>

                  {notifications.length === 0 ? (
                    <p className="p-4 text-center text-[9px] text-[#879994]">No active notifications.</p>
                  ) : (
                    notifications.map(n => (
                      <button
                        type="button"
                        key={n.id}
                        onClick={() => markNotificationRead(n.id, n.page)}
                        className={`flex w-full gap-2 rounded-xl p-2.5 text-left hover:bg-[#f3f6f4] ${n.read ? 'opacity-50' : ''}`}
                      >
                        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                          n.type === 'stock' ? 'bg-[#f36b2b]' : 'bg-[#5f77bf]'
                        }`} />
                        <span className="text-[9px] font-semibold leading-4">{n.message}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative" data-dropdown>
              <button
                type="button"
                onClick={() => { setProfileOpen(o => !o); setNotificationsOpen(false) }}
                className="flex items-center gap-2 rounded-full bg-[#e5ece8] p-1 pr-2.5"
              >
                <span className={`grid h-8 w-8 place-items-center rounded-full text-[10px] font-bold ${activeStaff.color}`}>
                  {activeStaff.name.split(' ').map(w => w[0]).join('').slice(0, 2)}
                </span>
                <div className="hidden text-left sm:block">
                  <p className="text-[11px] font-bold leading-none">{activeStaff.name}</p>
                  <p className="mt-1 text-[9px] text-[#78908b]">{activeStaff.role} mode</p>
                </div>
                <ChevronDown size={13} className="text-[#78908b]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 w-52 rounded-xl border border-[#dfe6e2] bg-white p-2 text-xs shadow-xl">
                  <button
                    type="button"
                    onClick={() => { setProfileOpen(false); applyAppMode(isSimpleMode ? 'default' : 'simple') }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#f3f6f4]"
                  >
                    <LayoutGrid size={12} /> Switch to {isSimpleMode ? 'Default' : 'Simple'} Mode
                  </button>
                  {activeStaff.permissions.includes('staff') && !isSimpleMode && (
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); setPage('staff') }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#f3f6f4]"
                    >
                      <UserCog size={12} /> Manage staff
                    </button>
                  )}
                  {activeStaff.role === 'Admin' && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setProfileOpen(false); setPage('settings') }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#f3f6f4]"
                      >
                        <Settings size={12} /> Company & Backup
                      </button>
                      <button
                        type="button"
                        onClick={() => { setProfileOpen(false); setDraftSettings(settings); setSettingsOpen(true) }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#f3f6f4]"
                      >
                        <Settings size={12} /> Quick Register Setup
                      </button>
                    </>
                  )}

                  {staff.filter(m => m.active && m.id !== activeStaffId).length > 0 && (
                    <>
                      <div className="my-1 border-t border-[#edf1ef]" />
                      <p className="px-3 py-1 text-[8px] font-bold uppercase tracking-wider text-[#94a39f]">
                        Switch staff
                      </p>
                      {staff
                        .filter(m => m.active && m.id !== activeStaffId)
                        .slice(0, 4)
                        .map(member => (
                          <button
                            type="button"
                            key={member.id}
                            onClick={() => { setProfileOpen(false); setSwitchTarget(member) }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#f3f6f4]"
                          >
                            <span className="text-[9px] font-bold">{member.name}</span>
                            <span className="text-[7px] text-[#879994]">{member.role}</span>
                          </button>
                        ))
                      }
                    </>
                  )}

                  <div className="my-1 border-t border-[#edf1ef]" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[#d95343] hover:bg-[#fff1ee]"
                  >
                    <LogOut size={12} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="p-4 pb-24 sm:p-6 lg:pb-6">{content}</main>
      </div>

      {/* ── Mobile Bottom Navigation ────────────────────────────────────────── */}
      <nav className="fixed inset-x-3 bottom-3 z-40 flex justify-around overflow-x-auto rounded-2xl border border-white/10 bg-[#102825]/95 p-2 shadow-2xl backdrop-blur-xl lg:hidden">
        {visibleNavItems.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`grid min-w-12 place-items-center gap-1 rounded-xl px-2 py-2 text-[8px] font-bold ${
                page === item.id ? 'bg-white text-[#17312d]' : 'text-white/55'
              }`}
            >
              <Icon size={17} />
              <span className="hidden min-[440px]:block">{item.label.split(' ')[0]}</span>
            </button>
          )
        })}
      </nav>

      {/* ── Modals ───────────────────────────────────────────────────────────── */}

      {paymentOrder && (
        <PaymentModal
          order={paymentOrder}
          cashier={activeStaff.name}
          onClose={() => setPaymentOrder(null)}
          onConfirm={handlePaymentConfirmed}
        />
      )}

      {receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          business={business}
          cashier={receiptOrder.cashier || activeStaff.name}
          initialPaperSize={settings.receiptPaper}
          onClose={() => setReceiptOrder(null)}
          onComplete={() => { setReceiptOrder(null); notify(`${receiptOrder.id} receipt printed`) }}
          notify={notify}
        />
      )}

      {switchTarget && (
        <StaffPinModal
          member={switchTarget}
          onClose={() => setSwitchTarget(null)}
          onSuccess={handleStaffSwitchSuccess}
        />
      )}

      {/* Quick Register Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#ec6428]">Configuration</p>
                <h2 className="mt-1 text-lg font-black">Register settings</h2>
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-[#f0f4f2]">
                <X size={15} />
              </button>
            </div>

            <label>
              <span className="mb-1.5 block text-[9px] font-bold text-[#647a74]">Register name</span>
              <input
                value={draftSettings.name}
                onChange={e => setDraftSettings(d => ({ ...d, name: e.target.value }))}
                className="w-full rounded-xl border border-[#dfe6e2] px-3 py-3 text-[10px] outline-none focus:border-[#ec6428]"
              />
            </label>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <label>
                <span className="mb-1.5 block text-[9px] font-bold text-[#647a74]">Default tax (%)</span>
                <input
                  type="number" min={0} max={100} step={0.5}
                  value={draftSettings.defaultTax}
                  onChange={e => setDraftSettings(d => ({ ...d, defaultTax: Math.max(0, Math.min(100, Number(e.target.value))) }))}
                  className="w-full rounded-xl border border-[#dfe6e2] px-3 py-3 text-[10px] outline-none focus:border-[#ec6428]"
                />
              </label>

              <label>
                <span className="mb-1.5 block text-[9px] font-bold text-[#647a74]">Receipt paper</span>
                <select
                  value={draftSettings.receiptPaper}
                  onChange={e => setDraftSettings(d => ({ ...d, receiptPaper: e.target.value as '58mm' | '80mm' }))}
                  className="w-full rounded-xl border border-[#dfe6e2] bg-white px-3 py-3 text-[10px] outline-none"
                >
                  <option value="80mm">80 mm thermal</option>
                  <option value="58mm">58 mm thermal</option>
                </select>
              </label>
            </div>

            <label className="mt-3 block">
              <span className="mb-1.5 block text-[9px] font-bold text-[#647a74]">
                Low-stock alert threshold — {draftSettings.lowStockThreshold}% of par
              </span>
              <input
                type="range" min={5} max={50} step={5}
                value={draftSettings.lowStockThreshold}
                onChange={e => setDraftSettings(d => ({ ...d, lowStockThreshold: Number(e.target.value) }))}
                className="w-full accent-[#ec6428]"
              />
            </label>

            <div className="mt-4 space-y-3">
              {(
                [
                  { key: 'autoKitchenPrint',  label: 'Auto-print kitchen tickets' },
                  { key: 'requireGuestCount', label: 'Require guest count on dine-in orders' },
                ] as const
              ).map(({ key, label }) => (
                <label key={key} className="flex items-center justify-between gap-3 text-[9px] font-bold text-[#647a74]">
                  {label}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftSettings[key]}
                    onClick={() => setDraftSettings(d => ({ ...d, [key]: !d[key] }))}
                    className={`relative h-5 w-9 rounded-full transition ${draftSettings[key] ? 'bg-[#ec6428]' : 'bg-[#dfe6e2]'}`}
                  >
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${draftSettings[key] ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </button>
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={resetBusiness}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#dfe6e2] py-3 text-[9px] font-bold text-[#60766f]"
            >
              <UserCog size={13} /> Edit business onboarding
            </button>

            <button
              type="button"
              onClick={saveSettings}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#173b35] py-3 text-[10px] font-extrabold text-white"
            >
              <Save size={14} /> Save settings
            </button>
          </div>
        </div>
      )}

      {/* ── Toast ────────────────────────────────────────────────────────────── */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#173b35] px-5 py-3 text-xs font-bold text-white shadow-2xl lg:bottom-7">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#62c794]">
            <Check size={12} />
          </span>
          {toast}
        </div>
      )}
    </div>
  )
}