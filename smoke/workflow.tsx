/* eslint-disable react-refresh/only-export-components */
// Test scaffolding: exports a run function alongside a helper component, which
// the fast-refresh rule disallows. The rule is a dev-experience concern, not a
// correctness check, and does not apply to smoke-test code.

import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { BusinessProfile, KitchenOrder, Product, StaffMember, StockItem } from '../src/lib/data'
import { makeStaffMember } from '../src/lib/data'
import { STORAGE_KEYS } from '../src/lib/storage'

import { PaymentModal } from '../src/components/PaymentModal'
import { ExpensesPage } from '../src/pages/Expenses'
import { InventoryPage } from '../src/pages/Inventory'
import { KitchenPage } from '../src/pages/Kitchen'
import { ShiftsPage } from '../src/pages/Shifts'
import { StaffPage } from '../src/pages/Staff'
import { ReportsPage } from '../src/pages/ReportsLive'

export interface TestResult {
  name: string
  ok: boolean
  error: string | null
  htmlLength: number
}

// ── Mock data ────────────────────────────────────────────────────────────────
const mockBusiness: BusinessProfile = {
  companyName: 'Test Restro',
  restaurantType: 'Cafe',
  phone: '03001234567',
  address: '12 Test St',
  currency: 'PKR',
  logo: '',
  ownerName: 'Admin',
  staffPin: '1234',
  receiptFooter: 'Thanks!',
}

const mockStaff: StaffMember[] = [
  makeStaffMember(1, 'Admin', 'Admin', { pin: '1234' }),
  makeStaffMember(2, 'Cashier', 'Cashier', { pin: '2345' }),
]

const mockProducts: Product[] = [
  { id: 1, name: 'Chicken Burger', category: 'Burgers', price: 350, basePrice: 350, preparationStation: 'kitchen' },
  { id: 2, name: 'Fries', category: 'Sides', price: 150, basePrice: 150 },
]

const mockStock: StockItem[] = [
  { id: 1, name: 'Chicken Patty', category: 'Protein', stock: 50, unit: 'pcs', par: 20, cost: 80, supplier: 'Supp A' },
  { id: 2, name: 'Flour', category: 'Bakery', stock: 5, unit: 'kg', par: 10, cost: 60, supplier: 'Supp B' },
]

const queuedOrder: KitchenOrder = {
  id: 'o1',
  table: 'T-1',
  guests: 2,
  source: 'Dine in',
  placed: '12:00',
  elapsed: 5,
  items: [{ productId: 1, name: 'Chicken Burger', qty: 2, unitPrice: 350, totalPrice: 700 }],
  status: 'Queued',
  subtotal: 700,
  taxRate: 8,
  taxAmount: 56,
  discountRate: 0,
  discountAmount: 0,
  total: 756,
  paymentMethod: 'Cash',
  paymentStatus: 'Unpaid',
  createdAt: Date.now(),
  timestamp: Date.now(),
  server: 'Admin',
  serviceType: 'Dine-In',
}

const noop = () => {}

// ── State capture (mimics React setState for assertions) ─────────────────────
function capture<T>() {
  let state: T | undefined
  const setter = ((v: React.SetStateAction<T>) => {
    state = typeof v === 'function' ? (v as (s: T) => T)(state as T) : v
  }) as React.Dispatch<React.SetStateAction<T>>
  return { setter, get: () => state }
}

// ── DOM interaction helpers ─────────────────────────────────────────────────
function setNativeValue(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  // Use the element's own prototype (works for both input & select without
  // referencing global constructor names that may be absent in Node+JSDOM).
  const proto = Object.getPrototypeOf(el)
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  if (setter) setter.call(el, value)
  else (el as HTMLInputElement).value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

function findByText(
  root: HTMLElement,
  text: string,
  selector = 'button, [role="button"], a'
): HTMLElement | null {
  const els = Array.from(root.querySelectorAll(selector)) as HTMLElement[]
  return els.find((el) => el.textContent && el.textContent.includes(text)) ?? null
}

function findInputByLabel(root: HTMLElement, labelText: string): HTMLInputElement | HTMLSelectElement | null {
  const labels = Array.from(root.querySelectorAll('label')) as HTMLElement[]
  for (const label of labels) {
    if (label.textContent && label.textContent.includes(labelText)) {
      const input = label.querySelector('input, select') as HTMLInputElement | HTMLSelectElement | null
      if (input) return input
    }
  }
  // Fallback: any input whose preceding label text matches
  const inputs = Array.from(root.querySelectorAll('input, select')) as HTMLElement[]
  for (const input of inputs) {
    const prev = input.previousElementSibling
    if (prev && prev.textContent && prev.textContent.includes(labelText)) return input
  }
  return null
}

// ── Renderer ─────────────────────────────────────────────────────────────────
async function render(el: React.ReactElement): Promise<{ root: Root; container: HTMLElement }> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(el)
  })
  return { root, container }
}

function unmount(root: Root, container: HTMLElement): void {
  act(() => {
    root.unmount()
  })
  container.remove()
}

function clearStorage(keys: string[]): void {
  for (const k of keys) localStorage.removeItem(k)
}

// ── Scenario runner ──────────────────────────────────────────────────────────
export async function runWorkflow(report: (r: TestResult) => void): Promise<void> {
  const scenarios: Array<{ name: string; run: () => Promise<void> }> = [
    { name: 'Cashier: PaymentModal confirm + invoice persist', run: cashierPayment },
    { name: 'Management: Record expense', run: recordExpense },
    { name: 'Management: Add supplier with opening balance', run: addSupplier },
    { name: 'Management: Add inventory stock item', run: addInventoryItem },
    { name: 'Kitchen: advance order Queued→Preparing→Ready→Served', run: kitchenAdvance },
    { name: 'Shift: open shift with float', run: openShift },
    { name: 'Staff: create team member', run: createStaff },
    { name: 'Reports: daily report reflects seeded data', run: viewReport },
    { name: 'Integration: expense written by Expenses is read by Reports', run: crossPageSync },
  ]

  for (const s of scenarios) {
    try {
      await s.run()
      report({ name: s.name, ok: true, error: null, htmlLength: 0 })
    } catch (e) {
      report({
        name: s.name,
        ok: false,
        error: 'FAIL: ' + String((e as Error).message || e),
        htmlLength: 0,
      })
    }
  }
}

// ── 1. Cashier: PaymentModal ────────────────────────────────────────────────
async function cashierPayment(): Promise<void> {
  clearStorage([STORAGE_KEYS.ORDERS, STORAGE_KEYS.ORDERS_LEGACY, STORAGE_KEYS.INVOICES, STORAGE_KEYS.INVOICES_LEGACY])
  // Seed the unpaid order so PaymentModal can persist the completed one
  localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify([queuedOrder]))

  let confirmed: KitchenOrder | null = null
  const { root, container } = await render(
    <PaymentModal
      order={queuedOrder}
      cashier="Admin"
      onClose={noop}
      onConfirm={(o) => {
        confirmed = o
      }}
    />
  )

  // Tender a larger amount than total (756) — change the tendered field
  const tendered = findInputByLabel(container, 'Tendered') ?? container.querySelector('input[type="text"]') as HTMLInputElement
  if (tendered) {
    await act(async () => {
      setNativeValue(tendered, '800')
    })
  }

  const confirmBtn = findByText(container, 'Confirm')
  if (!confirmBtn) throw new Error('Confirm payment button not found')

  await act(async () => {
    confirmBtn.click()
  })

  // onConfirm must have fired with a Paid order
  if (!confirmed) throw new Error('onConfirm was not called after clicking Confirm')
  if (confirmed.paymentStatus !== 'Paid') throw new Error('Confirmed order paymentStatus is not Paid')
  if (confirmed.paymentMethod !== 'Cash') throw new Error('Confirmed order paymentMethod is not Cash')

  // Invoice must have been persisted to storage
  const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORDERS) || '[]') as KitchenOrder[]
  const matched = persisted.find((o) => o.id === queuedOrder.id)
  if (!matched) throw new Error('Completed order was not persisted to phoenix_orders')
  if (matched.paymentStatus !== 'Paid') throw new Error('Persisted order is not marked Paid')

  unmount(root, container)
}

// ── 2. Management: Record expense ───────────────────────────────────────────
async function recordExpense(): Promise<void> {
  clearStorage([STORAGE_KEYS.EXPENSES, STORAGE_KEYS.SUPPLIERS, STORAGE_KEYS.SUPPLIER_PAYMENTS, STORAGE_KEYS.INVENTORY, STORAGE_KEYS.INVENTORY_LEGACY])
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(mockBusiness))

  const { root, container } = await render(<ExpensesPage notify={noop} />)

  // Open the record-expense modal
  const openBtn = findByText(container, 'Record Expense')
  if (!openBtn) throw new Error('Record Expense button not found')
  await act(async () => {
    openBtn.click()
  })

  // Fill the expense form
  const titleInput = findInputByLabel(container, 'Title') || findInputByLabel(container, 'Expense')
  const amountInput = findInputByLabel(container, 'Amount')
  if (!titleInput) throw new Error('Expense title input not found')
  if (!amountInput) throw new Error('Expense amount input not found')

  await act(async () => {
    setNativeValue(titleInput, 'Flour restock')
  })
  await act(async () => {
    setNativeValue(amountInput, '2400')
  })

  // Confirm creation (button text is "Save Expense Record" — use the precise
  // match so we don't re-click the "Record Expense" open button)
  const confirmBtn = findByText(container, 'Save Expense Record')
  if (!confirmBtn) throw new Error('Expense confirm button not found')
  await act(async () => {
    confirmBtn.click()
  })

  const expenses = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXPENSES) || '[]') as Array<{ title: string; amount: number }>
  const added = expenses.find((e) => e.title === 'Flour restock')
  if (!added) throw new Error('Expense was not written to phoenix_expenses')
  if (added.amount !== 2400) throw new Error('Expense amount incorrect: ' + added.amount)

  unmount(root, container)
}

// ── 3. Management: Add supplier ─────────────────────────────────────────────
async function addSupplier(): Promise<void> {
  clearStorage([STORAGE_KEYS.EXPENSES, STORAGE_KEYS.SUPPLIERS, STORAGE_KEYS.SUPPLIER_PAYMENTS, STORAGE_KEYS.INVENTORY, STORAGE_KEYS.INVENTORY_LEGACY])
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(mockBusiness))

  const { root, container } = await render(<ExpensesPage notify={noop} />)

  // Switch to Suppliers tab
  const suppliersTab = findByText(container, 'Suppliers')
  if (!suppliersTab) throw new Error('Suppliers tab not found')
  await act(async () => {
    suppliersTab.click()
  })

  // Open add-supplier modal
  const openBtn = findByText(container, 'Add New Supplier')
  if (!openBtn) throw new Error('Add New Supplier button not found')
  await act(async () => {
    openBtn.click()
  })

  const nameInput = findInputByLabel(container, 'Name') || findInputByLabel(container, 'Company')
  const balanceInput = findInputByLabel(container, 'Opening') || findInputByLabel(container, 'Balance')
  if (!nameInput) throw new Error('Supplier name input not found')
  if (!balanceInput) throw new Error('Supplier opening balance input not found')

  await act(async () => {
    setNativeValue(nameInput, 'Acme Distributors')
  })
  await act(async () => {
    setNativeValue(balanceInput, '5000')
  })

  const confirmBtn = findByText(container, 'Register Supplier')
  if (!confirmBtn) throw new Error('Supplier confirm button not found')
  await act(async () => {
    confirmBtn.click()
  })

  const suppliers = JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIERS) || '[]') as Array<{ name: string; balance: number }>
  const added = suppliers.find((s) => s.name === 'Acme Distributors')
  if (!added) throw new Error('Supplier was not written to phoenix_suppliers')
  if (added.balance !== 5000) throw new Error('Supplier opening balance incorrect: ' + added.balance)

  // Opening balance should also create a timeline record
  const timeline = JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIER_PAYMENTS) || '[]') as Array<{ type: string; amount: number }>
  const ob = timeline.find((t) => t.type === 'OPENING_BALANCE' && t.amount === 5000)
  if (!ob) throw new Error('Opening balance timeline record not created')

  unmount(root, container)
}

// ── 4. Management: Add inventory stock item ─────────────────────────────────
async function addInventoryItem(): Promise<void> {
  clearStorage([STORAGE_KEYS.INVENTORY, STORAGE_KEYS.INVENTORY_LEGACY, STORAGE_KEYS.MENU, STORAGE_KEYS.MENU_LEGACY])
  const { root, container } = await render(
    <InventoryPage stock={[]} setStock={noop} menuProducts={[]} setMenuProducts={noop} notify={noop} />
  )

  const addBtn = findByText(container, 'Add Stock Item')
  if (!addBtn) throw new Error('Add Stock Item button not found')
  await act(async () => {
    addBtn.click()
  })

  const nameInput = findInputByLabel(container, 'Ingredient Name') || findInputByLabel(container, 'Name')
  const stockInput = findInputByLabel(container, 'Stock')
  if (!nameInput) throw new Error('Ingredient name input not found')
  if (!stockInput) throw new Error('Stock level input not found')

  await act(async () => {
    setNativeValue(nameInput, 'Cooking Oil')
  })
  await act(async () => {
    setNativeValue(stockInput, '15')
  })

  const saveBtn = findByText(container, 'Save')
  if (!saveBtn) throw new Error('Inventory save button not found')
  await act(async () => {
    saveBtn.click()
  })

  const items = JSON.parse(localStorage.getItem(STORAGE_KEYS.INVENTORY) || '[]') as Array<{ name: string; stock: number }>
  const added = items.find((i) => i.name === 'Cooking Oil')
  if (!added) throw new Error('Inventory item was not written to phoenix_inventory')
  if (added.stock !== 15) throw new Error('Inventory stock level incorrect: ' + added.stock)

  unmount(root, container)
}

// ── 5. Kitchen: advance order through its lifecycle ─────────────────────────
// KitchenPage is prop-controlled (orders prop). A stateful wrapper holds the
// orders state so the page re-renders as the worker advances each order, and
// reports the latest orders back via a callback (no ref mutation).
function KitchenWrapper({
  initial,
  onLatest,
}: {
  initial: KitchenOrder[]
  onLatest: (orders: KitchenOrder[]) => void
}) {
  const [orders, setOrders] = React.useState(initial)
  React.useEffect(() => {
    onLatest(orders)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders])
  return <KitchenPage orders={orders} setOrders={setOrders} notify={noop} />
}

async function kitchenAdvance(): Promise<void> {
  let latestOrders: KitchenOrder[] = [queuedOrder]
  const onLatest = (orders: KitchenOrder[]) => {
    latestOrders = orders
  }
  const { root, container } = await render(
    <KitchenWrapper initial={[queuedOrder]} onLatest={onLatest} />
  )

  const findOrder = () =>
    Array.from(container.querySelectorAll('article')).find((a) => a.textContent?.includes('o1')) as HTMLElement | undefined

  // Step 1: Queued → Start preparing → Preparing
  let order = findOrder()
  if (!order) throw new Error('Kitchen order card not rendered')
  let btn = findByText(order, 'Start preparing')
  if (!btn) throw new Error('Start preparing button not found')
  await act(async () => {
    btn.click()
  })
  if (latestOrders[0]?.status !== 'Preparing') throw new Error('Order did not advance to Preparing')

  // Re-render happened; re-find the card
  order = findOrder()
  if (!order) throw new Error('Kitchen order card disappeared after Preparing')
  btn = findByText(order, 'Mark ready')
  if (!btn) throw new Error('Mark ready button not found')
  await act(async () => {
    btn.click()
  })
  if (latestOrders[0]?.status !== 'Ready') throw new Error('Order did not advance to Ready')

  // Step 3: Ready → Mark served → servedAt set
  order = findOrder()
  if (!order) throw new Error('Kitchen order card disappeared after Ready')
  btn = findByText(order, 'Mark served')
  if (!btn) throw new Error('Mark served button not found')
  await act(async () => {
    btn.click()
  })
  if (!latestOrders[0]?.servedAt) throw new Error('Order was not marked served (servedAt missing)')

  unmount(root, container)
}

// ── 6. Shift: open shift with float ──────────────────────────────────────────
async function openShift(): Promise<void> {
  clearStorage(['phoenix-shift-opened-at', 'phoenix-shift-float', STORAGE_KEYS.ACTIVE_SESSION, STORAGE_KEYS.SHIFT_OPEN])
  const shift = capture<boolean>()
  const { root, container } = await render(
    <ShiftsPage shiftOpen={false} setShiftOpen={shift.setter} staffName="Admin" orders={[]} staff={mockStaff} notify={noop} />
  )

  // Open-shift button: label changes with state
  const openBtn = findByText(container, 'Open Shift Float') || findByText(container, 'Open Shift')
  if (!openBtn) throw new Error('Open Shift Float button not found')
  await act(async () => {
    openBtn.click()
  })

  const floatInput = findInputByLabel(container, 'Float') || findInputByLabel(container, 'Starting')
  if (!floatInput) throw new Error('Starting float input not found in open-shift modal')
  await act(async () => {
    setNativeValue(floatInput, '10000')
  })

  const confirmBtn = findByText(container, 'Confirm') || findByText(container, 'Open Shift')
  if (!confirmBtn) throw new Error('Confirm & Open Shift button not found')
  await act(async () => {
    confirmBtn.click()
  })

  if (shift.get() !== true) throw new Error('Shift was not set to open')
  const storedFloat = localStorage.getItem('phoenix-shift-float')
  if (storedFloat !== '10000') throw new Error('Shift float not persisted: ' + storedFloat)

  unmount(root, container)
}

// ── 7. Staff: create team member ─────────────────────────────────────────────
async function createStaff(): Promise<void> {
  const staff = capture<StaffMember[]>()
  staff.setter(() => mockStaff)
  const { root, container } = await render(
    <StaffPage staff={mockStaff} setStaff={staff.setter} activeStaffId={1} onSwitch={noop} notify={noop} />
  )

  const addBtn = findByText(container, 'Add Staff Member')
  if (!addBtn) throw new Error('Add Staff Member button not found')
  await act(async () => {
    addBtn.click()
  })

  const nameInput = findInputByLabel(container, 'Full Name') || findInputByLabel(container, 'Name')
  const pinInput = findInputByLabel(container, 'PIN')
  if (!nameInput) throw new Error('Staff name input not found')
  if (!pinInput) throw new Error('Staff PIN input not found')

  await act(async () => {
    setNativeValue(nameInput, 'John Kitchen')
  })
  await act(async () => {
    setNativeValue(pinInput, '9999')
  })

  const createBtn = findByText(container, 'Create Staff Profile')
  if (!createBtn) throw new Error('Create Staff Profile button not found')
  await act(async () => {
    createBtn.click()
  })

  const members = staff.get() ?? []
  const added = members.find((m) => m.name === 'John Kitchen')
  if (!added) throw new Error('New staff member not added to state')
  if (added.pin !== '9999') throw new Error('Staff PIN incorrect: ' + added.pin)

  unmount(root, container)
}

// ── 8. Reports: daily report reflects seeded data ──────────────────────────
async function viewReport(): Promise<void> {
  clearStorage([STORAGE_KEYS.INVOICES, STORAGE_KEYS.INVOICES_LEGACY, STORAGE_KEYS.ORDERS, STORAGE_KEYS.ORDERS_LEGACY, STORAGE_KEYS.EXPENSES, STORAGE_KEYS.SUPPLIERS])
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(mockBusiness))

  // Seed a paid invoice and an expense
  const today = new Date().toISOString().slice(0, 10)
  localStorage.setItem(
    STORAGE_KEYS.INVOICES,
    JSON.stringify([
      {
        id: 'INV-1001',
        invoiceNumber: 'INV-1001',
        table: 'T-1',
        orderType: 'Dine-In',
        customer: 'Walk-in Guest',
        items: [{ name: 'Chicken Burger', qty: 2, unitPrice: 350 }],
        subtotal: 700,
        taxAmount: 56,
        discountAmount: 0,
        deliveryFee: 0,
        total: 756,
        paidAmount: 756,
        paymentMethod: 'Cash',
        status: 'Paid',
        paidAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        timestamp: Date.now(),
        date: today,
      },
    ])
  )
  localStorage.setItem(
    STORAGE_KEYS.EXPENSES,
    JSON.stringify([
      { id: 'EXP-1', title: 'Rent', vendor: 'Landlord', category: 'Rent & Operational', date: today, amount: 20000, status: 'Paid' },
    ])
  )

  const { root, container } = await render(
    <ReportsPage notify={noop} orders={[]} menuProducts={mockProducts} stock={mockStock} />
  )

  // Overview should show the invoice total (756) somewhere
  const html = container.innerHTML
  if (!html.includes('756')) throw new Error('Reports overview does not show seeded invoice total 756')

  // Switch to Expenses tab — the seeded expense should appear
  const expTab = findByText(container, 'Expenses')
  if (!expTab) throw new Error('Expenses tab not found in Reports')
  await act(async () => {
    expTab.click()
  })

  const html2 = container.innerHTML
  if (!html2.includes('Rent')) throw new Error('Reports expenses tab does not show seeded expense "Rent"')

  // Switch range to This week — still renders without error
  const weekBtn = findByText(container, 'This week')
  if (!weekBtn) throw new Error('This week range button not found')
  await act(async () => {
    weekBtn.click()
  })
  if (container.innerHTML.length < 50) throw new Error('Reports white-screened after switching to This week')

  unmount(root, container)
}

// ── 9. Integration: cross-page storage sync ──────────────────────────────────
async function crossPageSync(): Promise<void> {
  clearStorage([STORAGE_KEYS.EXPENSES, STORAGE_KEYS.SUPPLIERS, STORAGE_KEYS.SUPPLIER_PAYMENTS, STORAGE_KEYS.INVOICES, STORAGE_KEYS.ORDERS])
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(mockBusiness))

  // Step A: a worker records an expense in the Expenses page
  const { root: expRoot, container: expContainer } = await render(<ExpensesPage notify={noop} />)
  const openBtn = findByText(expContainer, 'Record Expense')
  await act(async () => {
    openBtn?.click()
  })
  const titleInput = findInputByLabel(expContainer, 'Title') || findInputByLabel(expContainer, 'Expense')
  const amountInput = findInputByLabel(expContainer, 'Amount')
  await act(async () => {
    setNativeValue(titleInput!, 'Gas bill')
  })
  await act(async () => {
    setNativeValue(amountInput!, '3500')
  })
  const confirmBtn = findByText(expContainer, 'Save Expense Record')
  await act(async () => {
    confirmBtn?.click()
  })
  unmount(expRoot, expContainer)

  // Step B: a manager opens the Reports page — it must read the expense from storage
  const { root: repRoot, container: repContainer } = await render(
    <ReportsPage notify={noop} orders={[]} menuProducts={mockProducts} stock={mockStock} />
  )
  const expTab = findByText(repContainer, 'Expenses')
  await act(async () => {
    expTab?.click()
  })
  const html = repContainer.innerHTML
  if (!html.includes('Gas bill')) throw new Error('Reports did not read expense "Gas bill" written by Expenses page')
  // money() formats with toLocaleString → 3500 renders as "3,500" (comma added)
  if (!html.includes('3,500')) throw new Error('Reports did not show expense amount 3,500 (raw 3500 formatted)')

  unmount(repRoot, repContainer)
}
