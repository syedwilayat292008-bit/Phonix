import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import {
  CircleDollarSign,
  Clock3,
  Edit3,
  Plus,
  Tag,
  Trash2,
  Truck,
  WalletCards,
  X,
  Package,
  Search,
  Eye,
  Printer,
  FileText,
  Phone,
  CheckCircle2,
  History,
  CreditCard,
  Calendar,
} from 'lucide-react'
import { money, normalizeStockItem } from '../lib/data'
import { STORAGE_KEYS, readStorage, writeStorage } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'
import { Field, StatCard } from '../components/UI'

/* =========================================================================
   INTERFACES & TYPES
   ========================================================================= */

interface BusinessProfile {
  name: string
  tagline: string
  address: string
  phone: string
  email: string
  taxId: string
  currencySymbol: string
}

interface Expense {
  id: number
  title: string
  vendor: string
  category: string
  date: string
  amount: number
  status: 'Paid' | 'Pending'
  poNumber?: string
  notes?: string
}

interface Supplier {
  id: string
  name: string
  category: string
  items: number
  balance: number
  initials: string
  color: string
  contact: string
  email?: string
}

interface InventoryItem {
  id: string
  name: string
  category?: string
  currentStock?: number
  stock?: number
  unit?: string
  costPerUnit?: number
  cost?: number
  minStock?: number
  supplier?: string
  supplierContact?: string
  sku?: string
}

interface POLineItem {
  id: string
  name: string
  category: string
  unit: string
  currentStock: number
  orderQty: number
  unitCost: number
  lineTotal: number
}

interface PurchaseOrderVoucher {
  poNumber: string
  date: string
  time: string
  supplier: Supplier
  items: POLineItem[]
  subtotal: number
  grandTotal: number
  paymentStatus: 'Paid' | 'Pending'
  notes?: string
}

export interface SupplierTimelineRecord {
  id: string
  supplierId: string
  supplierName: string
  date: string
  time: string
  timestamp: number
  type: 'BILL' | 'PAYMENT' | 'OPENING_BALANCE'
  amount: number
  method?: 'Cash Float' | 'Bank Transfer' | 'Cheque' | 'JazzCash' | 'EasyPaisa' | 'Petty Cash'
  reference: string
  notes?: string
  balanceAfter: number
}

/* =========================================================================
   DYNAMIC BUSINESS PROFILE RESOLVER
   ========================================================================= */

function getStoredBusinessProfile(): BusinessProfile {
  try {
    const raw = localStorage.getItem('phoenix_business_profile') || localStorage.getItem('phoenix_profile')
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        name: parsed.name || parsed.restaurantName || 'Restaurant POS',
        tagline: parsed.tagline || parsed.subHeader || 'Food & Dining Management',
        address: parsed.address || 'Store Location',
        phone: parsed.phone || parsed.contact || '',
        email: parsed.email || '',
        taxId: parsed.taxId || parsed.ntn || '',
        currencySymbol: parsed.currencySymbol || 'PKR',
      }
    }
  } catch (e) {
    console.error('Failed to parse business profile:', e)
  }
  return {
    name: 'Restaurant POS',
    tagline: 'Food & Dining Management',
    address: 'Store Location',
    phone: '',
    email: '',
    taxId: '',
    currencySymbol: 'PKR',
  }
}

/* =========================================================================
   CATEGORY PRESETS (EXTENDABLE)
   ========================================================================= */

const EXPENSE_CATEGORIES = [
  'Ingredients & Meat',
  'Dairy & Bakery',
  'Packaging & Disposables',
  'Beverages & Syrups',
  'Utilities (Gas, Electric, Water)',
  'Equipment & Maintenance',
  'Rent & Operational',
  'Cleaning & Sanitization',
  'Staff Wages & Tips',
  'Miscellaneous',
]

const SUPPLIER_CATEGORIES = [
  'Meat & Poultry',
  'Dairy & Cheese',
  'Produce & Vegetables',
  'Packaging & Disposables',
  'Beverages & Soft Drinks',
  'Bakery & Buns',
  'Equipment & Hardware',
  'General Distributor',
]

const AVATAR_COLORS = [
  'bg-[#edf1ff] text-[#5368ad]',
  'bg-[#e8f6ed] text-[#28845a]',
  'bg-[#fff0e8] text-[#ec6428]',
  'bg-[#fdf4ff] text-[#a855f7]',
  'bg-[#fef9c3] text-[#ca8a04]',
]

/** Reads + normalizes inventory from storage into the local InventoryItem shape. */
function loadInventoryFromStorage(): InventoryItem[] {
  try {
    const storedInv = readStorage<unknown[] | null>(STORAGE_KEYS.INVENTORY, null, STORAGE_KEYS.INVENTORY_LEGACY)
    if (Array.isArray(storedInv)) {
      return storedInv.map((item, idx) => {
        const norm = normalizeStockItem(item, idx)
        return {
          id: String(norm.id),
          name: norm.name || 'Stock Item',
          category: norm.category || 'General',
          currentStock: norm.stock,
          unit: norm.unit || 'units',
          costPerUnit: norm.cost,
          supplier: norm.supplier || '',
          supplierContact: norm.supplierContact || '',
          sku: String(norm.id),
        }
      })
    }
  } catch (e) {
    console.error('Failed to load inventory:', e)
  }
  return []
}

/** Pure supplier derivation: stored suppliers + auto-discovered ones from inventory. */
function buildSuppliers(inventory: InventoryItem[], storedSuppliers: Supplier[]): Supplier[] {
  const supplierList = Array.isArray(storedSuppliers) ? storedSuppliers : []
  const existingNames = new Set(supplierList.map((s) => s.name.toLowerCase().trim()))
  const discoveredSuppliers: Supplier[] = []

  inventory.forEach((item) => {
    const supName = (item.supplier || '').trim()
    if (supName && !existingNames.has(supName.toLowerCase())) {
      existingNames.add(supName.toLowerCase())
      const initials =
        supName
          .split(' ')
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'SP'

      discoveredSuppliers.push({
        id: `sup-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: supName,
        category: item.category || 'General Distributor',
        items: 0,
        balance: 0,
        initials,
        color: AVATAR_COLORS[(supplierList.length + discoveredSuppliers.length) % AVATAR_COLORS.length],
        contact: item.supplierContact || 'Contact not specified',
      })
    }
  })

  return [...supplierList, ...discoveredSuppliers].map((s) => {
    const count = inventory.filter(
      (inv) => (inv.supplier || '').toLowerCase().trim() === s.name.toLowerCase().trim()
    ).length
    return { ...s, items: count }
  })
}

export function ExpensesPage({
  notify,
  hideSuppliers = false,
}: {
  notify: (s: string) => void
  hideSuppliers?: boolean
}) {
  const [tab, setTab] = useState<'Expenses' | 'Suppliers'>('Expenses')
  const [showAddModal, setShowAddModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  // Modals & Selected states
  const [activeSupplierForPO, setActiveSupplierForPO] = useState<Supplier | null>(null)
  const [activeSupplierForEdit, setActiveSupplierForEdit] = useState<Supplier | null>(null)
  const [activeSupplierForItems, setActiveSupplierForItems] = useState<Supplier | null>(null)
  const [activeVoucherForPrint, setActiveVoucherForPrint] = useState<PurchaseOrderVoucher | null>(null)

  // Payment Timeline & Ledger States
  const [activeSupplierForTimeline, setActiveSupplierForTimeline] = useState<Supplier | null>(null)
  const [activeSupplierForPay, setActiveSupplierForPay] = useState<Supplier | null>(null)
  const [showStatementPrint, setShowStatementPrint] = useState(false)

  // PO Line Items Editor State
  const [poLines, setPoLines] = useState<POLineItem[]>([])
  const [poPaymentStatus, setPoPaymentStatus] = useState<'Paid' | 'Pending'>('Paid')
  const [poNotes, setPoNotes] = useState('')

  // Pay Supplier Form State
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    method: 'Cash Float' as NonNullable<SupplierTimelineRecord['method']>,
    reference: '',
    notes: '',
  })

  // Expense Form State
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: EXPENSE_CATEGORIES[0],
    vendor: 'Direct expense',
    amount: '',
    status: 'Paid' as 'Paid' | 'Pending',
  })

  // Supplier Form State
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    category: SUPPLIER_CATEGORIES[0],
    contact: '',
    email: '',
    openingBalance: '0',
  })

  // Edit Supplier Contact Form
  const [editSupplierForm, setEditSupplierForm] = useState({
    name: '',
    contact: '',
    category: SUPPLIER_CATEGORIES[0],
  })

  // Data States (hydrated lazily on mount — no effect, no render loop)
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>(() => loadInventoryFromStorage())
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    try {
      const stored = readStorage<Expense[] | null>(STORAGE_KEYS.EXPENSES, null)
      return Array.isArray(stored) ? stored : []
    } catch {
      return []
    }
  })
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const inv = loadInventoryFromStorage()
    const stored = readStorage<Supplier[] | null>(STORAGE_KEYS.SUPPLIERS, null)
    return buildSuppliers(inv, Array.isArray(stored) ? stored : [])
  })
  const [timelineRecords, setTimelineRecords] = useState<SupplierTimelineRecord[]>(() => {
    try {
      const stored = readStorage<SupplierTimelineRecord[] | null>(STORAGE_KEYS.SUPPLIER_PAYMENTS, null)
      return Array.isArray(stored) ? stored : []
    } catch {
      return []
    }
  })
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(() => getStoredBusinessProfile())

  /* -------------------------------------------------------------------------
     LOAD DATA FROM DYNAMIC STORAGE
     ------------------------------------------------------------------------- */
  const loadData = useCallback(() => {
    setBusinessProfile(getStoredBusinessProfile())
    setInventoryItems(loadInventoryFromStorage())

    try {
      const storedExpenses = readStorage<Expense[] | null>(STORAGE_KEYS.EXPENSES, null)
      setExpenses(Array.isArray(storedExpenses) ? storedExpenses : [])
    } catch (e) {
      console.error('Failed to load expenses:', e)
    }

    try {
      const storedTimeline = readStorage<SupplierTimelineRecord[] | null>(STORAGE_KEYS.SUPPLIER_PAYMENTS, null)
      setTimelineRecords(Array.isArray(storedTimeline) ? storedTimeline : [])
    } catch (e) {
      console.error('Failed to load timeline records:', e)
    }

    try {
      const storedSuppliers = readStorage<Supplier[] | null>(STORAGE_KEYS.SUPPLIERS, null)
      setSuppliers(buildSuppliers(loadInventoryFromStorage(), Array.isArray(storedSuppliers) ? storedSuppliers : []))
    } catch (e) {
      console.error('Failed to load suppliers:', e)
    }
  }, [])

  // Live sync with storage events (setState happens in event handlers, not the
  // effect body, so this is render-safe). Mount data is hydrated lazily above.
  useEffect(() => {
    const handleSync = () => loadData()
    window.addEventListener('storage', handleSync)
    window.addEventListener('phoenix:database-updated', handleSync)
    return () => {
      window.removeEventListener('storage', handleSync)
      window.removeEventListener('phoenix:database-updated', handleSync)
    }
  }, [loadData])

  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getExpenses, createExpense, subscribe } = usePhoenixSync()

  // Map data.ts ExpenseItem → local Expense shape for rendering.
  const mapExpense = (e: import('../lib/data').ExpenseItem): Expense => ({
    id: Number(e.id) || 0,
    title: e.title,
    vendor: e.supplier || 'Direct expense',
    category: e.category,
    date: e.date,
    amount: e.amount,
    status: e.status,
  })

  const refreshExpenses = useCallback(() => {
    getExpenses().then((items) => setExpenses(items.map(mapExpense)))
  }, [getExpenses])

  // Listen for expenses logged through the sync layer (LAN/multi-terminal).
  useEffect(() => {
    const unsub = subscribe('expense:logged', refreshExpenses)
    return unsub
  }, [subscribe, getExpenses, refreshExpenses])

  // Log an expense through the sync layer (persists + broadcasts).
  const logExpense = async (title: string, amount: number, category: string) => {
    await createExpense({
      title,
      description: title,
      amount,
      category,
      date: new Date().toISOString().slice(0, 10),
    })
  }

  /* -------------------------------------------------------------------------
     PERSISTENCE HANDLERS
     ------------------------------------------------------------------------- */
  const saveExpenses = (newExpenses: Expense[]) => {
    setExpenses(newExpenses)
    writeStorage(STORAGE_KEYS.EXPENSES, newExpenses)
  }

  const saveSuppliers = (newSuppliers: Supplier[]) => {
    setSuppliers(newSuppliers)
    writeStorage(STORAGE_KEYS.SUPPLIERS, newSuppliers)
  }

  const saveTimelineRecords = (newTimeline: SupplierTimelineRecord[]) => {
    setTimelineRecords(newTimeline)
    writeStorage(STORAGE_KEYS.SUPPLIER_PAYMENTS, newTimeline)
  }

  const saveInventory = (newItems: InventoryItem[]) => {
    setInventoryItems(newItems)
    const normalized = newItems.map((it, idx) =>
      normalizeStockItem(
        {
          id: it.id,
          name: it.name,
          category: it.category,
          stock: it.currentStock ?? it.stock ?? 0,
          unit: it.unit,
          par: 0,
          cost: it.costPerUnit,
          supplier: it.supplier,
          supplierContact: it.supplierContact,
        },
        idx
      )
    )
    writeStorage(STORAGE_KEYS.INVENTORY, normalized, STORAGE_KEYS.INVENTORY_LEGACY)
  }

  /* -------------------------------------------------------------------------
     METRICS & COMPUTED PROPERTIES
     ------------------------------------------------------------------------- */
  const expenseTotal = useMemo(() => expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [expenses])
  const pendingTotal = useMemo(
    () => expenses.filter((item) => item.status === 'Pending').reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [expenses]
  )
  const supplierBalanceTotal = useMemo(() => suppliers.reduce((sum, item) => sum + (Number(item.balance) || 0), 0), [suppliers])
  const totalLinkedStockItems = useMemo(() => suppliers.reduce((sum, item) => sum + (item.items || 0), 0), [suppliers])

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return expenses
    return expenses.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.vendor.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    )
  }, [expenses, searchQuery])

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return suppliers
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.contact.toLowerCase().includes(q)
    )
  }, [suppliers, searchQuery])

  const getSupplierInventory = (supplierName: string) => {
    return inventoryItems.filter(
      (item) => (item.supplier || '').toLowerCase().trim() === supplierName.toLowerCase().trim()
    )
  }

  const getSupplierTimeline = (supplierIdOrName: string) => {
    return timelineRecords
      .filter(
        (t) =>
          t.supplierId === supplierIdOrName ||
          t.supplierName.toLowerCase().trim() === supplierIdOrName.toLowerCase().trim()
      )
      .sort((a, b) => b.timestamp - a.timestamp)
  }

  /* -------------------------------------------------------------------------
     PURCHASE ORDER & TIMELINE INTEGRATION
     ------------------------------------------------------------------------- */
  const openPurchaseOrderModal = (supplier: Supplier) => {
    setActiveSupplierForPO(supplier)
    const linked = getSupplierInventory(supplier.name)
    if (linked.length > 0) {
      setPoLines(
        linked.map((item) => ({
          id: String(item.id),
          name: item.name,
          category: item.category || 'Ingredients',
          unit: item.unit || 'units',
          currentStock: item.currentStock || item.stock || 0,
          orderQty: 10,
          unitCost: item.costPerUnit || item.cost || 0,
          lineTotal: 10 * (item.costPerUnit || item.cost || 0),
        }))
      )
    } else {
      setPoLines([
        {
          id: `INV-${Date.now()}`,
          name: `${supplier.name} Item`,
          category: supplier.category,
          unit: 'units',
          currentStock: 0,
          orderQty: 10,
          unitCost: 100,
          lineTotal: 1000,
        },
      ])
    }
    setPoPaymentStatus('Paid')
    setPoNotes('')
  }

  const handleConfirmPurchaseOrder = () => {
    if (!activeSupplierForPO) return
    const activeLines = poLines.filter((l) => l.orderQty > 0)
    if (activeLines.length === 0) {
      notify('Please enter an order quantity greater than 0 for at least one item')
      return
    }

    const totalPoAmount = activeLines.reduce((sum, line) => sum + line.lineTotal, 0)
    const poNumber = `PO-${Date.now().toString().slice(-6)}`
    const now = new Date()
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    // 1. Update Inventory Stock Levels directly
    const updatedInventory = [...inventoryItems]
    activeLines.forEach((line) => {
      const idx = updatedInventory.findIndex((it) => it.id === line.id || it.name.toLowerCase() === line.name.toLowerCase())
      if (idx !== -1) {
        const prev = updatedInventory[idx]
        updatedInventory[idx] = {
          ...prev,
          currentStock: (prev.currentStock || prev.stock || 0) + line.orderQty,
          costPerUnit: line.unitCost > 0 ? line.unitCost : prev.costPerUnit,
          supplier: activeSupplierForPO.name,
          supplierContact: activeSupplierForPO.contact,
        }
      } else {
        updatedInventory.push({
          id: line.id,
          name: line.name,
          category: line.category,
          currentStock: line.orderQty,
          minStock: 10,
          costPerUnit: line.unitCost,
          unit: line.unit,
          supplier: activeSupplierForPO.name,
          supplierContact: activeSupplierForPO.contact,
          sku: line.id,
        })
      }
    })
    saveInventory(updatedInventory)

    // 2. Log Expense Record
    const newExpense: Expense = {
      id: Date.now(),
      title: `Goods Receipt (${poNumber}) - ${activeSupplierForPO.name}`,
      vendor: activeSupplierForPO.name,
      category: activeSupplierForPO.category,
      date: dateStr,
      amount: totalPoAmount,
      status: poPaymentStatus,
      poNumber: poNumber,
      notes: poNotes || `${activeLines.length} stock items received and replenished into inventory.`,
    }
    saveExpenses([newExpense, ...expenses])

    // 3. Update Supplier Balance & Timeline Tracker
    let newBalance = activeSupplierForPO.balance
    const timelineEntriesToAppend: SupplierTimelineRecord[] = []

    if (poPaymentStatus === 'Pending') {
      newBalance += totalPoAmount
      timelineEntriesToAppend.push({
        id: `TL-BILL-${Date.now()}`,
        supplierId: activeSupplierForPO.id,
        supplierName: activeSupplierForPO.name,
        date: dateStr,
        time: timeStr,
        timestamp: Date.now(),
        type: 'BILL',
        amount: totalPoAmount,
        reference: poNumber,
        notes: `Inward Stock Received (${activeLines.length} items). Balance credit due.`,
        balanceAfter: newBalance,
      })
    } else {
      timelineEntriesToAppend.push({
        id: `TL-BILL-${Date.now()}`,
        supplierId: activeSupplierForPO.id,
        supplierName: activeSupplierForPO.name,
        date: dateStr,
        time: timeStr,
        timestamp: Date.now(),
        type: 'BILL',
        amount: totalPoAmount,
        reference: poNumber,
        notes: `Inward Stock Received (${activeLines.length} items).`,
        balanceAfter: newBalance + totalPoAmount,
      })

      timelineEntriesToAppend.push({
        id: `TL-PAY-${Date.now() + 1}`,
        supplierId: activeSupplierForPO.id,
        supplierName: activeSupplierForPO.name,
        date: dateStr,
        time: timeStr,
        timestamp: Date.now() + 1,
        type: 'PAYMENT',
        amount: totalPoAmount,
        method: 'Cash Float',
        reference: `PAY-${poNumber}`,
        notes: `Paid immediately upon inward delivery.`,
        balanceAfter: newBalance,
      })
    }

    const updatedSuppliers = suppliers.map((s) =>
      s.id === activeSupplierForPO.id ? { ...s, balance: newBalance } : s
    )
    saveSuppliers(updatedSuppliers)
    saveTimelineRecords([...timelineEntriesToAppend, ...timelineRecords])

    // 4. Construct A4 Voucher for instant preview & printing
    const voucher: PurchaseOrderVoucher = {
      poNumber,
      date: dateStr,
      time: timeStr,
      supplier: { ...activeSupplierForPO, balance: newBalance },
      items: activeLines,
      subtotal: totalPoAmount,
      grandTotal: totalPoAmount,
      paymentStatus: poPaymentStatus,
      notes: poNotes,
    }

    setActiveSupplierForPO(null)
    setActiveVoucherForPrint(voucher)
    notify(`Stock updated! Received ${activeLines.length} items (${money(totalPoAmount)})`)
  }

  /* -------------------------------------------------------------------------
     RECORD PAYMENT TOWARDS SUPPLIER BALANCE
     ------------------------------------------------------------------------- */
  const handleOpenPayModal = (supplier: Supplier) => {
    setActiveSupplierForPay(supplier)
    setPaymentForm({
      amount: supplier.balance > 0 ? String(supplier.balance) : '',
      method: 'Cash Float',
      reference: `PAY-${Date.now().toString().slice(-5)}`,
      notes: '',
    })
  }

  const handleConfirmSupplierPayment = () => {
    if (!activeSupplierForPay) return
    const payAmount = parseFloat(paymentForm.amount)
    if (isNaN(payAmount) || payAmount <= 0) {
      notify('Please enter a valid payment amount')
      return
    }

    const now = new Date()
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const remainingBal = Math.max(0, activeSupplierForPay.balance - payAmount)

    // 1. Create Timeline Payment Record
    const newRecord: SupplierTimelineRecord = {
      id: `TL-PAY-${Date.now()}`,
      supplierId: activeSupplierForPay.id,
      supplierName: activeSupplierForPay.name,
      date: dateStr,
      time: timeStr,
      timestamp: Date.now(),
      type: 'PAYMENT',
      amount: payAmount,
      method: paymentForm.method,
      reference: paymentForm.reference || `PAY-${Date.now().toString().slice(-5)}`,
      notes: paymentForm.notes || `Disbursement payment via ${paymentForm.method}`,
      balanceAfter: remainingBal,
    }
    saveTimelineRecords([newRecord, ...timelineRecords])

    // 2. Update Supplier Balance
    const updatedSuppliers = suppliers.map((s) =>
      s.id === activeSupplierForPay.id ? { ...s, balance: remainingBal } : s
    )
    saveSuppliers(updatedSuppliers)

    // 3. Log into Expenses Ledger
    const newExpense: Expense = {
      id: Date.now(),
      title: `Supplier Payment - ${activeSupplierForPay.name}`,
      vendor: activeSupplierForPay.name,
      category: activeSupplierForPay.category,
      date: dateStr,
      amount: payAmount,
      status: 'Paid',
      poNumber: newRecord.reference,
      notes: `Settlement via ${paymentForm.method}. Prev Balance: ${money(activeSupplierForPay.balance)} -> New: ${money(remainingBal)}`,
    }
    saveExpenses([newExpense, ...expenses])

    notify(`Payment of ${money(payAmount)} recorded for ${activeSupplierForPay.name}`)
    setActiveSupplierForPay(null)
  }

  const handleCreateSupplier = () => {
    if (!supplierForm.name.trim()) return notify('Enter supplier company name')

    const initials =
      supplierForm.name
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'SP'

    const openingBal = parseFloat(supplierForm.openingBalance) || 0
    const supplierId = `sup-${Date.now()}`

    const newSupplier: Supplier = {
      id: supplierId,
      name: supplierForm.name.trim(),
      category: supplierForm.category,
      items: 0,
      balance: openingBal,
      initials,
      color: AVATAR_COLORS[suppliers.length % AVATAR_COLORS.length],
      contact: supplierForm.contact.trim() || 'No contact specified',
      email: supplierForm.email.trim(),
    }

    saveSuppliers([newSupplier, ...suppliers])

    if (openingBal > 0) {
      const now = new Date()
      const obEntry: SupplierTimelineRecord = {
        id: `TL-OB-${Date.now()}`,
        supplierId: supplierId,
        supplierName: newSupplier.name,
        date: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        timestamp: Date.now(),
        type: 'OPENING_BALANCE',
        amount: openingBal,
        reference: 'OB-LEDGER',
        notes: 'Opening payable balance entered upon registration',
        balanceAfter: openingBal,
      }
      saveTimelineRecords([obEntry, ...timelineRecords])
    }

    setShowAddModal(false)
    setSupplierForm({
      name: '',
      category: SUPPLIER_CATEGORIES[0],
      contact: '',
      email: '',
      openingBalance: '0',
    })
    notify(`Supplier "${newSupplier.name}" added successfully`)
  }

  const handleCreateExpense = async () => {
    const amountNum = parseFloat(expenseForm.amount)
    if (!expenseForm.title.trim()) return notify('Enter an expense title')
    if (isNaN(amountNum) || amountNum <= 0) return notify('Enter a valid amount')

    const newExpense: Expense = {
      id: Date.now(),
      title: expenseForm.title.trim(),
      vendor: expenseForm.vendor,
      category: expenseForm.category,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      amount: amountNum,
      status: expenseForm.status,
    }

    // Persist through the sync layer (writes storage + broadcasts), then
    // refresh local state from storage.
    await logExpense(newExpense.title, newExpense.amount, newExpense.category)
    refreshExpenses()
    setShowAddModal(false)
    setExpenseForm({
      title: '',
      category: EXPENSE_CATEGORIES[0],
      vendor: 'Direct expense',
      amount: '',
      status: 'Paid',
    })
    notify(`Expense recorded: ${money(amountNum)}`)
  }

  return (
    <div className="space-y-5">
      {/* Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={WalletCards} label="Total Recorded Expenses" value={money(expenseTotal)} meta={`${expenses.length} records`} tone="orange" />
        <StatCard icon={Truck} label="Active Suppliers" value={String(suppliers.length)} meta={`${totalLinkedStockItems} linked inventory items`} tone="blue" />
        <StatCard icon={Clock3} label="Pending Bills" value={money(pendingTotal)} meta={`${expenses.filter((i) => i.status === 'Pending').length} unpaid`} tone="red" />
        <StatCard icon={CircleDollarSign} label="Supplier Payables" value={money(supplierBalanceTotal)} meta="Open supplier credit" tone="green" />
      </div>

      {/* Main Panel */}
      <section className="overflow-hidden rounded-2xl border border-[#dfe6e2] bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-[#e9eeeb] p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex rounded-xl bg-[#f0f4f2] p-1">
              {(hideSuppliers ? (['Expenses'] as const) : (['Expenses', 'Suppliers'] as const)).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTab(item)}
                  className={`rounded-lg px-5 py-2 text-xs font-black transition ${
                    tab === item ? 'bg-white text-[#173b35] shadow-sm' : 'text-[#81948f]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="relative hidden w-56 sm:block">
              <Search size={14} className="absolute left-3 top-2.5 text-[#8fa09b]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${tab.toLowerCase()}...`}
                className="w-full rounded-xl border border-[#dfe6e2] bg-[#fbfcfb] py-1.5 pl-8 pr-3 text-xs font-semibold text-[#173b35] outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#f36b2b] px-4 py-2.5 text-xs font-black text-white shadow-md hover:bg-[#df5a20]"
          >
            <Plus size={15} />
            {tab === 'Expenses' ? 'Record Expense' : 'Add New Supplier'}
          </button>
        </div>

        {/* Tab 1: Expenses */}
        {tab === 'Expenses' ? (
          <div className="overflow-x-auto">
            {filteredExpenses.length === 0 ? (
              <div className="p-12 text-center text-[#81948f]">
                <Tag size={32} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm font-black text-[#173b35]">No expense records found</p>
                <p className="mt-1 text-xs text-[#8fa09b]">Record operating expenses or receive purchase orders to see items here.</p>
              </div>
            ) : (
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="bg-[#f8faf9] text-[11px] font-black uppercase tracking-wider text-[#81948f]">
                    <th className="px-5 py-3.5">Expense / PO Title</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th className="pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf1ef] text-xs">
                  {filteredExpenses.map((item) => (
                    <tr key={item.id} className="transition hover:bg-[#fbfdfc]">
                      <td className="px-5 py-3.5">
                        <p className="font-black text-[#173b35]">{item.title}</p>
                        <p className="mt-0.5 text-[11px] font-bold text-[#8fa09b]">{item.vendor}</p>
                      </td>
                      <td>
                        <span className="rounded-full bg-[#f0f4f2] px-2.5 py-1 text-[11px] font-bold text-[#556c66]">
                          {item.category}
                        </span>
                      </td>
                      <td className="font-bold text-[#667c76]">{item.date}</td>
                      <td className="font-black text-[#173b35]">{money(item.amount)}</td>
                      <td>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                            item.status === 'Paid' ? 'bg-[#e8f6ed] text-[#28845a]' : 'bg-[#fff5e8] text-[#a96516]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            saveExpenses(expenses.filter((e) => e.id !== item.id))
                            notify(`Expense "${item.title}" deleted`)
                          }}
                          className="ml-auto grid h-8 w-8 place-items-center rounded-lg bg-[#fff0ed] text-[#d45243] hover:bg-[#ffe2dc]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          /* Tab 2: Suppliers Grid */
          <div className="grid gap-4 bg-[#f7f9f8] p-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredSuppliers.length === 0 ? (
              <div className="col-span-full p-12 text-center text-[#81948f]">
                <Truck size={36} className="mx-auto mb-2 opacity-40 text-[#173b35]" />
                <p className="text-sm font-black text-[#173b35]">No suppliers registered yet</p>
                <p className="mt-1 text-xs text-[#8fa09b]">Click "Add New Supplier" to create supplier directories and track payment ledgers.</p>
              </div>
            ) : (
              filteredSuppliers.map((supplier) => {
                const supTimeline = getSupplierTimeline(supplier.name)
                const hasBalance = supplier.balance > 0

                return (
                  <article
                    key={supplier.id || supplier.name}
                    className="flex flex-col justify-between rounded-2xl border border-[#dfe6e2] bg-white p-4 shadow-sm transition hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-sm font-black ${supplier.color}`}>
                          {supplier.initials}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-black text-[#173b35]">{supplier.name}</h3>
                              <span className="mt-0.5 inline-block text-[11px] font-bold text-[#879994]">
                                {supplier.category}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSupplierForEdit(supplier)
                                  setEditSupplierForm({
                                    name: supplier.name,
                                    contact: supplier.contact,
                                    category: supplier.category,
                                  })
                                }}
                                title="Edit Contact"
                                className="rounded-lg p-1.5 hover:bg-[#f0f4f2]"
                              >
                                <Edit3 size={14} className="text-[#81948f]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  saveSuppliers(suppliers.filter((s) => s.id !== supplier.id))
                                  notify(`Supplier "${supplier.name}" removed`)
                                }}
                                title="Delete supplier"
                                className="rounded-lg p-1.5 hover:bg-[#fff0ed] hover:text-[#d45243]"
                              >
                                <Trash2 size={14} className="text-[#81948f]" />
                              </button>
                            </div>
                          </div>

                          <p className="mt-2 flex items-center gap-1 text-xs font-bold text-[#23423b]">
                            <Phone size={12} className="text-[#f36b2b]" />
                            <span className="truncate">{supplier.contact || 'No phone set'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#f5f8f6] p-3 text-xs">
                        <div>
                          <p className="text-[11px] font-bold text-[#879994]">Linked Stock</p>
                          <button
                            type="button"
                            onClick={() => setActiveSupplierForItems(supplier)}
                            className="mt-1 flex items-center gap-1 font-black text-[#173b35] hover:text-[#ec6428]"
                          >
                            <Package size={13} className="text-[#ec6428]" />
                            <span>{supplier.items} Items</span>
                            <Eye size={12} className="opacity-70" />
                          </button>
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-[#879994]">Payable Balance</p>
                          <div className="mt-1 flex items-center gap-1">
                            <b className={`font-black ${hasBalance ? 'text-[#d65b42]' : 'text-[#2d9360]'}`}>
                              {money(supplier.balance)}
                            </b>
                            {hasBalance ? (
                              <span className="rounded bg-[#ffebe6] px-1.5 py-0.5 text-[9px] font-black text-[#d65b42]">
                                DUE
                              </span>
                            ) : (
                              <span className="rounded bg-[#e8f6ed] px-1.5 py-0.5 text-[9px] font-black text-[#28845a]">
                                CLEAR
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions & Payment Timeline Tracker Buttons */}
                    <div className="mt-4 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveSupplierForTimeline(supplier)}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#cbdad4] bg-white py-2 text-xs font-black text-[#173b35] transition hover:bg-[#edf4f1]"
                        >
                          <History size={13} className="text-[#f36b2b]" />
                          <span>Timeline ({supTimeline.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenPayModal(supplier)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                            hasBalance
                              ? 'bg-[#28845a] text-white shadow hover:bg-[#206f4a]'
                              : 'bg-[#f0f4f2] text-[#637a74] hover:bg-[#e4ece8]'
                          }`}
                        >
                          <CreditCard size={13} />
                          <span>{hasBalance ? 'Pay Bill' : 'Record Pay'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => openPurchaseOrderModal(supplier)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#173b35] py-2.5 text-xs font-black text-white transition hover:bg-[#112d28]"
                      >
                        <Truck size={14} className="text-[#5cd698]" />
                        <span>Order &amp; Add to Inventory</span>
                      </button>
                    </div>
                  </article>
                )
              })
            )}
          </div>
        )}
      </section>

      {/* ── MODAL 1: SUPPLIER PAYMENT TIMELINE & LEDGER TRACKER ──────────────── */}
      {activeSupplierForTimeline && (
        <SupplierTimelineModal
          supplier={activeSupplierForTimeline}
          timeline={getSupplierTimeline(activeSupplierForTimeline.name)}
          onClose={() => setActiveSupplierForTimeline(null)}
          onOpenPayModal={() => {
            const s = activeSupplierForTimeline
            setActiveSupplierForTimeline(null)
            handleOpenPayModal(s)
          }}
          onPrintStatement={() => setShowStatementPrint(true)}
          onDeleteRecord={(recordId) => {
            const updated = timelineRecords.filter((r) => r.id !== recordId)
            saveTimelineRecords(updated)
            notify('Timeline record removed')
          }}
        />
      )}

      {/* ── MODAL 2: RECORD PAYMENT TOWARDS SUPPLIER ──────────────────────────── */}
      {activeSupplierForPay && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-[#0c1e1b]/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ef] pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#28845a]">
                  SETTLEMENT / DISBURSEMENT
                </span>
                <h3 className="text-base font-black text-[#173b35]">Pay Supplier</h3>
                <p className="text-xs font-bold text-[#627a74]">{activeSupplierForPay.name}</p>
              </div>
              <button
                onClick={() => setActiveSupplierForPay(null)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#fdf3f0] p-3.5 border border-[#fedad2]">
              <div>
                <span className="text-[10px] font-black uppercase text-[#9e4635]">Current Due Balance</span>
                <p className="text-lg font-black text-[#d65b42]">{money(activeSupplierForPay.balance)}</p>
              </div>
              {activeSupplierForPay.balance > 0 && (
                <button
                  type="button"
                  onClick={() => setPaymentForm((p) => ({ ...p, amount: String(activeSupplierForPay.balance) }))}
                  className="rounded-xl bg-[#d65b42] px-3 py-1.5 text-[11px] font-black text-white hover:bg-[#ba4c35]"
                >
                  Pay Full Due
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-bold text-[#556d66]">Payment Amount ({businessProfile.currencySymbol}) *</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm((prev) => ({ ...prev, amount: e.target.value }))}
                  placeholder="Enter amount to pay..."
                  className="w-full rounded-xl border border-[#cbdad4] bg-white px-3.5 py-2.5 text-sm font-black text-[#173b35] outline-none focus:border-[#28845a]"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-[#556d66]">Payment Mode</label>
                <select
                  value={paymentForm.method}
                  onChange={(e) =>
                    setPaymentForm((prev) => ({
                      ...prev,
                      method: e.target.value as NonNullable<SupplierTimelineRecord['method']>,
                    }))
                  }
                  className="w-full rounded-xl border border-[#cbdad4] bg-white px-3 py-2.5 font-bold outline-none"
                >
                  <option value="Cash Float">Cash Float (Drawer)</option>
                  <option value="Bank Transfer">Bank Transfer / Online</option>
                  <option value="JazzCash">JazzCash Account</option>
                  <option value="EasyPaisa">EasyPaisa Hub</option>
                  <option value="Cheque">Bank Cheque / Draft</option>
                  <option value="Petty Cash">Petty Cash Voucher</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-bold text-[#556d66]">Reference / Voucher #</label>
                <input
                  value={paymentForm.reference}
                  onChange={(e) => setPaymentForm((prev) => ({ ...prev, reference: e.target.value }))}
                  placeholder="e.g. PAY-1002 or Bank Ref"
                  className="w-full rounded-xl border border-[#cbdad4] bg-white px-3.5 py-2 font-bold text-[#173b35] outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-[#556d66]">Notes / Handover Details</label>
                <input
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. Settlement notes"
                  className="w-full rounded-xl border border-[#cbdad4] bg-white px-3.5 py-2 font-semibold text-[#173b35] outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-[#edf1ef] pt-4">
              <button
                type="button"
                onClick={() => setActiveSupplierForPay(null)}
                className="rounded-xl px-4 py-2.5 text-xs font-bold text-[#627a74] hover:bg-[#edf2f0]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSupplierPayment}
                className="flex items-center gap-1.5 rounded-xl bg-[#28845a] px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-[#1e6f49]"
              >
                <CheckCircle2 size={15} /> Confirm &amp; Log Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: PURCHASE ORDER & STOCK REPLENISHMENT BUILDER ──────────────── */}
      {activeSupplierForPO && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0c1e1b]/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[24px] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ef] pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#f36b2b]">
                  MUTUAL INVENTORY RESTOCKING
                </span>
                <h2 className="text-base font-black text-[#173b35]">
                  Purchase Order — {activeSupplierForPO.name}
                </h2>
                <p className="text-xs font-semibold text-[#667e78]">
                  Phone: {activeSupplierForPO.contact}
                </p>
              </div>
              <button
                onClick={() => setActiveSupplierForPO(null)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4">
              <p className="text-xs font-bold text-[#516b64]">
                Enter quantities to receive and automatically update stock in the inventory ledger:
              </p>

              <div className="mt-3 max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                {poLines.map((line, idx) => (
                  <div
                    key={line.id || idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dfe6e2] bg-[#fcfdfd] p-3 text-xs"
                  >
                    <div className="w-48">
                      <p className="font-black text-[#173b35]">{line.name}</p>
                      <p className="text-[10px] text-[#8fa09b]">
                        Current Stock: {line.currentStock} {line.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div>
                        <label className="block text-[9px] font-bold text-[#657b75]">Add Qty ({line.unit})</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={line.orderQty}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0
                            setPoLines((lines) =>
                              lines.map((l, i) =>
                                i === idx ? { ...l, orderQty: val, lineTotal: val * l.unitCost } : l
                              )
                            )
                          }}
                          className="w-20 rounded-lg border border-[#cbdad4] bg-white px-2 py-1 font-black outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[9px] font-bold text-[#657b75]">Unit Rate ({businessProfile.currencySymbol})</label>
                        <input
                          type="number"
                          step="any"
                          value={line.unitCost}
                          onChange={(e) => {
                            const cost = parseFloat(e.target.value) || 0
                            setPoLines((lines) =>
                              lines.map((l, i) =>
                                i === idx ? { ...l, unitCost: cost, lineTotal: l.orderQty * cost } : l
                              )
                            )
                          }}
                          className="w-20 rounded-lg border border-[#cbdad4] bg-white px-2 py-1 font-black outline-none"
                        />
                      </div>

                      <div className="w-24 text-right">
                        <span className="block text-[9px] font-bold text-[#657b75]">Line Total</span>
                        <span className="font-black text-[#173b35]">{money(line.lineTotal)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Total & Payment Options */}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#edf1ef] pt-3 text-xs">
                <div>
                  <label className="mb-1 block font-bold text-[#657b75]">Payment Status</label>
                  <select
                    value={poPaymentStatus}
                    onChange={(e) => setPoPaymentStatus(e.target.value as 'Paid' | 'Pending')}
                    className="w-full rounded-xl border border-[#dfe6e2] bg-white px-3 py-2 font-bold outline-none"
                  >
                    <option value="Paid">Paid Immediately (Cash Float)</option>
                    <option value="Pending">Unpaid (Add to Supplier Balance / Credit)</option>
                  </select>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-black uppercase text-[#81948f]">Order Grand Total</span>
                  <p className="text-xl font-black text-[#f36b2b]">
                    {money(poLines.reduce((acc, l) => acc + l.lineTotal, 0))}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-[#edf1ef] pt-4">
              <button
                type="button"
                onClick={() => setActiveSupplierForPO(null)}
                className="rounded-xl px-4 py-2.5 text-xs font-bold text-[#61766f] hover:bg-[#edf2f0]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPurchaseOrder}
                className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-[#de5c1f]"
              >
                <CheckCircle2 size={15} /> Confirm &amp; Add to Inventory
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 4: A4 PURCHASE ORDER & GOODS RECEIPT NOTE (A4 PRINTABLE VOUCHER) ── */}
      {activeVoucherForPrint && (
        <A4PurchaseReceiptModal
          voucher={activeVoucherForPrint}
          businessProfile={businessProfile}
          onClose={() => setActiveVoucherForPrint(null)}
        />
      )}

      {/* ── MODAL 5: A4 SUPPLIER ACCOUNT STATEMENT (PRINTABLE) ───────────────── */}
      {showStatementPrint && activeSupplierForTimeline && (
        <A4SupplierStatementModal
          supplier={activeSupplierForTimeline}
          timeline={getSupplierTimeline(activeSupplierForTimeline.name)}
          businessProfile={businessProfile}
          onClose={() => setShowStatementPrint(false)}
        />
      )}

      {/* ── MODAL 6: VIEW INVENTORY ITEMS ─────────────────────────────────────── */}
      {activeSupplierForItems && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0c1e1b]/55 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#edf1ef] pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#ec6428]">
                  Inventory Linkage
                </p>
                <h3 className="text-base font-black text-[#173b35]">{activeSupplierForItems.name}</h3>
                <p className="text-xs text-[#718780]">{activeSupplierForItems.contact}</p>
              </div>
              <button
                onClick={() => setActiveSupplierForItems(null)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
              {getSupplierInventory(activeSupplierForItems.name).map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-xl border border-[#edf1ef] bg-[#fbfcfb] p-3 text-xs"
                >
                  <div>
                    <p className="font-black text-[#173b35]">{inv.name}</p>
                    <p className="text-[10px] text-[#8fa09b]">Category: {inv.category}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-[#173b35]">
                      {inv.currentStock ?? inv.stock ?? 0} {inv.unit || 'units'}
                    </p>
                    <p className="text-[10px] font-bold text-[#ec6428]">
                      Cost: {money(inv.costPerUnit || inv.cost || 0)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 7: RECORD EXPENSE OR ADD SUPPLIER ───────────────────────────── */}
      {showAddModal && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0c1e1b]/55 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#ec6428]">
                  {tab === 'Expenses' ? 'Purchasing & Cost' : 'Supplier Registry'}
                </p>
                <h2 className="mt-1 text-base font-black text-[#173b35]">
                  {tab === 'Expenses' ? 'Record an Expense' : 'Add New Supplier'}
                </h2>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2]"
              >
                <X size={15} />
              </button>
            </div>

            {tab === 'Expenses' ? (
              <div className="space-y-3">
                <Field
                  label="Expense Title *"
                  placeholder="e.g. Kitchen Supplies"
                  value={expenseForm.title}
                  onChange={(v) => setExpenseForm((c) => ({ ...c, title: v }))}
                />
                <Field
                  label="Amount *"
                  type="number"
                  placeholder="0.00"
                  value={expenseForm.amount}
                  onChange={(v) => setExpenseForm((c) => ({ ...c, amount: v }))}
                />
                <button
                  type="button"
                  onClick={handleCreateExpense}
                  className="mt-4 w-full rounded-xl bg-[#f36b2b] py-3 text-xs font-black text-white shadow-md hover:bg-[#df5a20]"
                >
                  Save Expense Record
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <Field
                  label="Supplier Name *"
                  placeholder="e.g. Fresh Dairy Hub"
                  value={supplierForm.name}
                  onChange={(v) => setSupplierForm((c) => ({ ...c, name: v }))}
                />
                <Field
                  label="Phone Number / Address"
                  placeholder="e.g. +92 300 0000000"
                  value={supplierForm.contact}
                  onChange={(v) => setSupplierForm((c) => ({ ...c, contact: v }))}
                />
                <Field
                  label="Opening Balance"
                  type="number"
                  placeholder="0.00"
                  value={supplierForm.openingBalance}
                  onChange={(v) => setSupplierForm((c) => ({ ...c, openingBalance: v }))}
                />
                <button
                  type="button"
                  onClick={handleCreateSupplier}
                  className="mt-4 w-full rounded-xl bg-[#173b35] py-3 text-xs font-black text-white shadow-md hover:bg-[#122e29]"
                >
                  Register Supplier
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL 8: EDIT SUPPLIER PHONE / DETAILS ────────────────────────────── */}
      {activeSupplierForEdit && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0c1e1b]/55 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-[#173b35]">Edit Supplier Contact</h3>
            <div className="mt-4 space-y-3 text-xs">
              <Field
                label="Supplier Business Name"
                value={editSupplierForm.name}
                onChange={(v) => setEditSupplierForm((prev) => ({ ...prev, name: v }))}
              />
              <Field
                label="Contact Phone / Address"
                value={editSupplierForm.contact}
                onChange={(v) => setEditSupplierForm((prev) => ({ ...prev, contact: v }))}
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setActiveSupplierForEdit(null)}
                className="flex-1 rounded-xl border border-[#dfe6e2] py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const updated = suppliers.map((s) =>
                    s.id === activeSupplierForEdit.id
                      ? {
                          ...s,
                          name: editSupplierForm.name.trim() || s.name,
                          contact: editSupplierForm.contact.trim() || s.contact,
                        }
                      : s
                  )
                  saveSuppliers(updated)
                  notify('Supplier contact details updated')
                  setActiveSupplierForEdit(null)
                }}
                className="flex-1 rounded-xl bg-[#173b35] py-2 text-xs font-black text-white"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* =========================================================================
   MODAL COMPONENT: SUPPLIER PAYMENT TIMELINE & LEDGER TRACKER
   ========================================================================= */
function SupplierTimelineModal({
  supplier,
  timeline,
  onClose,
  onOpenPayModal,
  onPrintStatement,
  onDeleteRecord,
}: {
  supplier: Supplier
  timeline: SupplierTimelineRecord[]
  onClose: () => void
  onOpenPayModal: () => void
  onPrintStatement: () => void
  onDeleteRecord: (id: string) => void
}) {
  const [filter, setFilter] = useState<'ALL' | 'PAYMENTS' | 'BILLS'>('ALL')

  const totalBilled = useMemo(
    () => timeline.filter((t) => t.type === 'BILL' || t.type === 'OPENING_BALANCE').reduce((acc, t) => acc + t.amount, 0),
    [timeline]
  )
  const totalPaid = useMemo(
    () => timeline.filter((t) => t.type === 'PAYMENT').reduce((acc, t) => acc + t.amount, 0),
    [timeline]
  )

  const filteredTimeline = useMemo(() => {
    if (filter === 'PAYMENTS') return timeline.filter((t) => t.type === 'PAYMENT')
    if (filter === 'BILLS') return timeline.filter((t) => t.type === 'BILL' || t.type === 'OPENING_BALANCE')
    return timeline
  }, [timeline, filter])

  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0c1e1b]/65 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-[26px] bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="border-b border-[#edf1ef] bg-[#f8faf9] px-6 py-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span className={`grid h-12 w-12 place-items-center rounded-2xl text-base font-black ${supplier.color}`}>
                {supplier.initials}
              </span>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#f36b2b]">
                  PAYMENT TIMELINE &amp; AUDIT LEDGER
                </span>
                <h2 className="text-base font-black text-[#173b35]">{supplier.name}</h2>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#667e78]">
                  <Phone size={12} className="text-[#f36b2b]" /> {supplier.contact}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrintStatement}
                className="flex items-center gap-1.5 rounded-xl border border-[#cbdad4] bg-white px-3.5 py-2 text-xs font-black text-[#173b35] shadow-sm hover:bg-[#edf4f1]"
              >
                <Printer size={14} /> Statement
              </button>
              <button
                type="button"
                onClick={onOpenPayModal}
                className="flex items-center gap-1.5 rounded-xl bg-[#28845a] px-4 py-2 text-xs font-black text-white shadow hover:bg-[#1e6f49]"
              >
                <CreditCard size={14} /> Record Pay
              </button>
              <button
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#e8efec] hover:bg-[#d8e2df]"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#dfe6e2] bg-white p-3">
              <span className="text-[10px] font-black uppercase text-[#81948f]">Total Inward Billed</span>
              <p className="mt-0.5 text-sm font-black text-[#173b35]">{money(totalBilled)}</p>
            </div>
            <div className="rounded-xl border border-[#dfe6e2] bg-white p-3">
              <span className="text-[10px] font-black uppercase text-[#81948f]">Total Settled / Paid</span>
              <p className="mt-0.5 text-sm font-black text-[#28845a]">{money(totalPaid)}</p>
            </div>
            <div className="rounded-xl border border-[#fedad2] bg-[#fff6f4] p-3">
              <span className="text-[10px] font-black uppercase text-[#9e4635]">Current Outstanding</span>
              <p className={`mt-0.5 text-sm font-black ${supplier.balance > 0 ? 'text-[#d65b42]' : 'text-[#28845a]'}`}>
                {money(supplier.balance)}
              </p>
            </div>
          </div>

          {/* Timeline Filter Tabs */}
          <div className="mt-4 flex gap-1.5">
            {(['ALL', 'PAYMENTS', 'BILLS'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-black transition ${
                  filter === mode ? 'bg-[#173b35] text-white shadow-sm' : 'bg-[#e9eeeb] text-[#637a74] hover:bg-[#dfe6e2]'
                }`}
              >
                {mode === 'ALL'
                  ? `All Timeline (${timeline.length})`
                  : mode === 'PAYMENTS'
                  ? `Payments (${timeline.filter((t) => t.type === 'PAYMENT').length})`
                  : `Bills / Inward (${timeline.filter((t) => t.type !== 'PAYMENT').length})`}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline Stream */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#fcfdfd]">
          {filteredTimeline.length === 0 ? (
            <div className="py-16 text-center text-[#81948f]">
              <History size={36} className="mx-auto mb-2 opacity-40 text-[#173b35]" />
              <p className="text-sm font-black text-[#173b35]">No timeline transactions found</p>
              <p className="text-xs text-[#81948f]">Stock orders and recorded payments will appear here chronologically.</p>
            </div>
          ) : (
            <div className="relative pl-6 before:absolute before:bottom-3 before:left-2 before:top-3 before:w-0.5 before:bg-[#cbdad4]">
              {filteredTimeline.map((item, idx) => {
                const isPayment = item.type === 'PAYMENT'
                const isOpening = item.type === 'OPENING_BALANCE'

                return (
                  <div key={item.id || idx} className="relative mb-6 last:mb-2 group">
                    <div
                      className={`absolute -left-[30px] top-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white shadow-sm text-white ${
                        isPayment ? 'bg-[#28845a]' : isOpening ? 'bg-[#3b82f6]' : 'bg-[#f36b2b]'
                      }`}
                    >
                      {isPayment ? (
                        <CheckCircle2 size={12} />
                      ) : isOpening ? (
                        <Calendar size={11} />
                      ) : (
                        <Truck size={11} />
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#dfe6e2] bg-white p-4 shadow-sm transition hover:shadow-md">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#f0f4f2] pb-2.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                                isPayment
                                  ? 'bg-[#e8f6ed] text-[#28845a]'
                                  : isOpening
                                  ? 'bg-[#edf1ff] text-[#4863ad]'
                                  : 'bg-[#fff0e8] text-[#ec6428]'
                              }`}
                            >
                              {isPayment ? 'Disbursement Paid' : isOpening ? 'Opening Balance' : 'Stock Inward Bill'}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-[#81948f]">
                              Ref: {item.reference}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-[#667e78]">
                            {item.date} • {item.time}
                          </p>
                        </div>

                        <div className="text-right">
                          <p
                            className={`text-base font-black ${
                              isPayment ? 'text-[#28845a]' : 'text-[#f36b2b]'
                            }`}
                          >
                            {isPayment ? `-${money(item.amount)}` : `+${money(item.amount)}`}
                          </p>
                          <span className="text-[10px] font-bold text-[#8fa09b]">
                            Balance After: {money(item.balanceAfter)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 text-[#516b64]">
                          {item.method && (
                            <span className="flex items-center gap-1 rounded-md bg-[#f0f4f2] px-2 py-0.5 text-[11px] font-bold text-[#204037]">
                              <CreditCard size={11} /> {item.method}
                            </span>
                          )}
                          <span className="font-medium">{item.notes || 'No notes added'}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteRecord(item.id)}
                          title="Delete Timeline Entry"
                          className="opacity-0 group-hover:opacity-100 transition rounded-lg p-1 text-[#8fa09b] hover:bg-[#fff0ed] hover:text-[#d45243]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* =========================================================================
   A4 DESIGN SUPPLIER ACCOUNT STATEMENT (PRINTABLE MODAL)
   ========================================================================= */
function A4SupplierStatementModal({
  supplier,
  timeline,
  businessProfile,
  onClose,
}: {
  supplier: Supplier
  timeline: SupplierTimelineRecord[]
  businessProfile: BusinessProfile
  onClose: () => void
}) {
  const printRef = useRef<HTMLDivElement>(null)

  const handlePrint = () => {
    window.print()
  }

  const totalPaid = timeline
    .filter((t) => t.type === 'PAYMENT')
    .reduce((acc, t) => acc + t.amount, 0)

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="flex max-h-[96vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#e5ebe8] px-6 py-4">
          <div className="flex items-center gap-2">
            <FileText className="text-[#f36b2b]" size={20} />
            <h2 className="text-sm font-black text-[#172624]">A4 Supplier Account Statement &amp; Payment History</h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 rounded-xl bg-[#173b35] px-5 py-2 text-xs font-black text-white shadow-md hover:bg-[#102b26]"
            >
              <Printer size={15} /> Print Statement
            </button>
            <button
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-gray-500 hover:text-black"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#f0f4f2] p-6">
          <div
            ref={printRef}
            className="mx-auto w-[210mm] min-h-[297mm] bg-white p-10 shadow-lg text-[#172624] text-xs font-sans print:shadow-none print:m-0 print:p-8"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b-2 border-[#173b35] pb-5">
              <div>
                <h1 className="text-2xl font-black tracking-tight text-[#173b35] uppercase">{businessProfile.name}</h1>
                <p className="text-[11px] font-bold text-[#556e67] uppercase">{businessProfile.tagline}</p>
                <p className="mt-1 text-[10px] text-[#788e87]">
                  {businessProfile.address} {businessProfile.phone && `• Tel: ${businessProfile.phone}`}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded-md bg-[#173b35] px-3 py-1 text-[10px] font-black uppercase text-white">
                  STATEMENT OF ACCOUNT
                </span>
                <p className="mt-1.5 text-xs font-black text-[#172624]">Supplier: {supplier.name}</p>
                <p className="text-[10px] text-[#718780]">Generated: {new Date().toLocaleDateString('en-GB')}</p>
              </div>
            </div>

            {/* Account Overview Cards */}
            <div className="mt-6 grid grid-cols-3 gap-4 rounded-xl bg-[#f8faf9] p-4 border border-[#e1e9e5]">
              <div>
                <span className="text-[9px] font-black uppercase tracking-wider text-[#81948f]">SUPPLIER CONTACT</span>
                <p className="mt-1 text-sm font-black text-[#173b35]">{supplier.name}</p>
                <p className="text-xs font-bold text-[#455c56]">{supplier.contact}</p>
              </div>
              <div>
                <span className="text-[9px] font-black uppercase tracking-wider text-[#81948f]">TOTAL SETTLED</span>
                <p className="mt-1 text-sm font-black text-[#28845a]">{money(totalPaid)}</p>
                <p className="text-[10px] text-[#718780]">Debited Disbursements</p>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-black uppercase tracking-wider text-[#81948f]">CLOSING BALANCE DUE</span>
                <p className="mt-1 text-base font-black text-[#f36b2b]">{money(supplier.balance)}</p>
                <p className="text-[10px] text-[#718780]">{supplier.balance > 0 ? 'Payable Outstanding' : 'All Clear'}</p>
              </div>
            </div>

            {/* Statement Ledger Table */}
            <div className="mt-6">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-[#173b35] bg-[#edf2f0] text-[10px] font-black uppercase tracking-wider text-[#173b35]">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Ref / Voucher</th>
                    <th className="py-2.5 px-3">Transaction Description</th>
                    <th className="py-2.5 px-3">Payment Mode</th>
                    <th className="py-2.5 px-3 text-right">Billed (Cr)</th>
                    <th className="py-2.5 px-3 text-right">Paid (Dr)</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3ece8]">
                  {timeline.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-semibold text-[#516b64]">{item.date}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#172624]">{item.reference}</td>
                      <td className="py-2.5 px-3 font-bold text-[#173b35]">{item.notes || item.type}</td>
                      <td className="py-2.5 px-3 text-[#627771]">{item.method || 'Inward Bill'}</td>
                      <td className="py-2.5 px-3 text-right font-black text-[#172624]">
                        {item.type !== 'PAYMENT' ? money(item.amount) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-[#28845a]">
                        {item.type === 'PAYMENT' ? money(item.amount) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-[#f36b2b]">
                        {money(item.balanceAfter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Signatures */}
            <div className="mt-16 grid grid-cols-2 gap-12 pt-8 text-center text-[10px] font-bold text-[#61766f]">
              <div>
                <div className="mx-auto mb-2 w-44 border-b border-[#a8bcb5]" />
                <span>Accountant / Store Manager</span>
              </div>
              <div>
                <div className="mx-auto mb-2 w-44 border-b border-[#a8bcb5]" />
                <span>Supplier / Authorized Representative</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* =========================================================================
   A4 DESIGN PURCHASE ORDER & GOODS RECEIPT NOTE (PRINTABLE MODAL)
   ========================================================================= */
function A4PurchaseReceiptModal({
  voucher,
  businessProfile,
  onClose,
}: {
  voucher: PurchaseOrderVoucher
  businessProfile: BusinessProfile
  onClose: () => void
}) {
  const printRef = useRef<HTMLDivElement>(null)

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="flex max-h-[96vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between border-b border-[#e5ebe8] px-6 py-4">
          <div className="flex items-center gap-2">
            <FileText className="text-[#f36b2b]" size={20} />
            <h2 className="text-sm font-black text-[#172624]">A4 Goods Receipt &amp; Purchase Invoice</h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 rounded-xl bg-[#173b35] px-5 py-2 text-xs font-black text-white shadow-md hover:bg-[#102b26]"
            >
              <Printer size={15} /> Print A4 Receipt
            </button>
            <button
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-gray-500 hover:text-black"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Printable A4 Container */}
        <div className="flex-1 overflow-y-auto bg-[#f0f4f2] p-6">
          <div
            ref={printRef}
            id="a4-purchase-invoice"
            className="mx-auto w-[210mm] min-h-[297mm] bg-white p-10 shadow-lg text-[#172624] text-xs font-sans print:shadow-none print:m-0 print:p-8"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b-2 border-[#173b35] pb-5">
              <div>
                <h1 className="text-2xl font-black tracking-tight text-[#173b35] uppercase">{businessProfile.name}</h1>
                <p className="text-[11px] font-bold text-[#556e67] uppercase">{businessProfile.tagline}</p>
                <p className="mt-1 text-[10px] text-[#788e87]">
                  {businessProfile.address} {businessProfile.phone && `• Tel: ${businessProfile.phone}`}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded-md bg-[#173b35] px-3 py-1 text-[10px] font-black uppercase text-white">
                  GOODS RECEIPT NOTE (GRN)
                </span>
                <p className="mt-1.5 text-xs font-black text-[#172624]">Ref: {voucher.poNumber}</p>
                <p className="text-[10px] text-[#718780]">
                  Date: {voucher.date} • {voucher.time}
                </p>
              </div>
            </div>

            {/* Vendor & Store Info */}
            <div className="mt-6 grid grid-cols-2 gap-6 rounded-xl bg-[#f8faf9] p-4 border border-[#e1e9e5]">
              <div>
                <span className="text-[9px] font-black uppercase tracking-wider text-[#81948f]">
                  SUPPLIER DETAILS
                </span>
                <p className="mt-1 text-sm font-black text-[#173b35]">{voucher.supplier.name}</p>
                <p className="text-xs font-bold text-[#455c56]">Phone: {voucher.supplier.contact}</p>
                <p className="text-[11px] text-[#718780]">Category: {voucher.supplier.category}</p>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-black uppercase tracking-wider text-[#81948f]">
                  INVENTORY INWARD DESTINATION
                </span>
                <p className="mt-1 text-sm font-black text-[#173b35]">Main Kitchen &amp; Stock Ledger</p>
                <p className="text-xs font-bold text-[#455c56]">Payment: {voucher.paymentStatus.toUpperCase()}</p>
                <p className="text-[11px] text-[#718780]">Receiver: Store Manager / Admin</p>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="mt-6">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-[#173b35] bg-[#edf2f0] text-[10px] font-black uppercase tracking-wider text-[#173b35]">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Raw Ingredient / Item</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Received Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Rate</th>
                    <th className="py-2.5 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3ece8]">
                  {voucher.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-bold">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-black text-[#172624]">{it.name}</td>
                      <td className="py-2.5 px-3 text-[#526a63]">{it.category}</td>
                      <td className="py-2.5 px-3 text-right font-black text-[#173b35]">
                        +{it.orderQty} {it.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#425953]">{money(it.unitCost)}</td>
                      <td className="py-2.5 px-3 text-right font-black text-[#172624]">{money(it.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary Box */}
            <div className="mt-6 flex justify-end">
              <div className="w-72 rounded-xl bg-[#f8faf9] p-4 border border-[#e1e9e5] space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#627771]">Subtotal:</span>
                  <span className="font-bold text-[#172624]">{money(voucher.subtotal)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#627771]">Tax &amp; Freight:</span>
                  <span className="font-bold text-[#172624]">0.00</span>
                </div>
                <div className="flex justify-between border-t border-[#d8e3de] pt-2 text-sm font-black text-[#173b35]">
                  <span>Total Payable:</span>
                  <span className="text-[#f36b2b]">{money(voucher.grandTotal)}</span>
                </div>
              </div>
            </div>

            {/* Signatures */}
            <div className="mt-14 grid grid-cols-3 gap-8 pt-8 text-center text-[10px] font-bold text-[#61766f]">
              <div>
                <div className="mx-auto mb-2 w-32 border-b border-[#a8bcb5]" />
                <span>Store Incharge / Received By</span>
              </div>
              <div>
                <div className="mx-auto mb-2 w-32 border-b border-[#a8bcb5]" />
                <span>Head Chef / Quality Check</span>
              </div>
              <div>
                <div className="mx-auto mb-2 w-32 border-b border-[#a8bcb5]" />
                <span>Supplier / Driver Signature</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ExpensesPage