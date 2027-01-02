import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type {
  BusinessProfile,
  KitchenOrder,
  Product,
  StaffMember,
  StockItem,
} from '../src/lib/data'
import { makeStaffMember } from '../src/lib/data'

import { Onboarding } from '../src/pages/Onboarding'
import { LoginPage } from '../src/pages/Login'
import { POSTerminal } from '../src/pages/POS'
import { TablesPage } from '../src/pages/Tables'
import { KitchenPage } from '../src/pages/Kitchen'
import { InventoryPage } from '../src/pages/Inventory'
import { InvoicesPage } from '../src/pages/Invoices'
import { ReportsPage } from '../src/pages/ReportsLive'
import { ExpensesPage } from '../src/pages/Expenses'
import { StaffPage } from '../src/pages/Staff'
import { ShiftsPage } from '../src/pages/Shifts'
import { SettingsPage } from '../src/pages/Settings'
import { MenuItemModal } from '../src/components/MenuItemModal'
import { PaymentModal } from '../src/components/PaymentModal'
import { InventoryModal, ReceiptModal } from '../src/components/UI'

export interface TestResult {
  name: string
  ok: boolean
  error: string | null
  htmlLength: number
}

class Boundary extends React.Component<
  { name: string; report: (r: TestResult) => void; children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    this.props.report({ name: this.props.name, ok: false, error: String(error && error.message ? error.message : error), htmlLength: 0 })
  }
  render() {
    if (this.state.error) return null
    return this.props.children
  }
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
  {
    id: 1,
    name: 'Chicken Burger',
    category: 'Burgers',
    price: 350,
    basePrice: 350,
    preparationStation: 'kitchen',
    variants: [{ id: 'v1', name: 'Large', priceAdjustment: 50, recipeMultiplier: 1.2 }],
    recipe: [{ name: 'Chicken Patty', quantity: 1, unit: 'pcs' }],
  },
  { id: 2, name: 'Fries', category: 'Sides', price: 150, basePrice: 150 },
  { id: 3, name: 'Coke', category: 'Drinks', price: 80, basePrice: 80 },
]

const mockStock: StockItem[] = [
  { id: 1, name: 'Chicken Patty', category: 'Protein', stock: 50, unit: 'pcs', par: 20, cost: 80, supplier: 'Supp A' },
  { id: 2, name: 'Flour', category: 'Bakery', stock: 5, unit: 'kg', par: 10, cost: 60, supplier: 'Supp B' },
]

const mockOrders: KitchenOrder[] = [
  {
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
    paidAt: String(Date.now()),
    paidTimestamp: Date.now(),
    server: 'Admin',
    serviceType: 'Dine-In',
  },
  {
    id: 'o2',
    table: 'Pickup',
    source: 'Takeaway',
    placed: '11:00',
    elapsed: 60,
    items: [{ productId: 2, name: 'Fries', qty: 1, unitPrice: 150, totalPrice: 150 }],
    status: 'Served',
    subtotal: 150,
    taxRate: 8,
    taxAmount: 12,
    discountRate: 0,
    discountAmount: 0,
    total: 162,
    paymentMethod: 'Cash',
    paymentStatus: 'Paid',
    createdAt: Date.now() - 3600000,
    timestamp: Date.now() - 3600000,
    paidAt: String(Date.now() - 3600000),
    paidTimestamp: Date.now() - 3600000,
    servedAt: String(Date.now() - 3000000),
    server: 'Admin',
  },
]

const noop = () => {}
const setStock = noop as unknown as React.Dispatch<React.SetStateAction<StockItem[]>>
const setMenuProducts = noop as unknown as React.Dispatch<React.SetStateAction<Product[]>>
const setOrders = noop as unknown as React.Dispatch<React.SetStateAction<KitchenOrder[]>>
const setStaff = noop as unknown as React.Dispatch<React.SetStateAction<StaffMember[]>>
const onOpenPOS = (table: string, guests: number): void => {
  void table
  void guests
}

export async function runAll(report: (r: TestResult) => void): Promise<void> {
  const cases: Array<{ name: string; el: React.ReactElement }> = [
    { name: 'Onboarding', el: <Onboarding onComplete={noop} /> },
    { name: 'LoginPage', el: <LoginPage business={mockBusiness} staff={mockStaff} onLogin={noop} /> },
    {
      name: 'POSTerminal',
      el: (
        <POSTerminal
          menuProducts={mockProducts}
          tableOptions={['T-1', 'T-2', 'Pickup']}
          cart={[{ ...mockProducts[0], qty: 2 }]}
          tax={8}
          discount={0}
          subtotal={700}
          grandTotal={756}
          orders={mockOrders}
          selectedTable="Pickup"
          guests={1}
          onTable={noop}
          onGuests={noop}
          onAdd={noop}
          onQty={noop}
          onUpdateCartItem={noop}
          onTax={noop}
          onDiscount={noop}
          onTransfer={noop}
          onReceipt={noop}
          notify={noop}
        />
      ),
    },
    { name: 'TablesPage', el: <TablesPage staffName="Admin" orders={mockOrders} notify={noop} onOpenPOS={onOpenPOS} /> },
    { name: 'KitchenPage', el: <KitchenPage orders={mockOrders} setOrders={setOrders} notify={noop} /> },
    {
      name: 'InventoryPage',
      el: <InventoryPage stock={mockStock} setStock={setStock} menuProducts={mockProducts} setMenuProducts={setMenuProducts} notify={noop} />,
    },
    { name: 'InvoicesPage', el: <InvoicesPage orders={mockOrders} setOrders={setOrders} staffName="Admin" notify={noop} /> },
    { name: 'ReportsPage', el: <ReportsPage notify={noop} orders={mockOrders} menuProducts={mockProducts} stock={mockStock} /> },
    { name: 'ExpensesPage', el: <ExpensesPage notify={noop} /> },
    { name: 'StaffPage', el: <StaffPage staff={mockStaff} setStaff={setStaff} activeStaffId={1} onSwitch={noop} notify={noop} /> },
    { name: 'ShiftsPage', el: <ShiftsPage shiftOpen={true} setShiftOpen={noop} staffName="Admin" orders={mockOrders} staff={mockStaff} notify={noop} /> },
    { name: 'SettingsPage', el: <SettingsPage orders={mockOrders} setOrders={setOrders} menuProducts={mockProducts} setMenuProducts={setMenuProducts} notify={noop} /> },
    {
      name: 'MenuItemModal(open)',
      el: <MenuItemModal isOpen={true} product={mockProducts[0]} inventory={mockStock} categories={['Burgers', 'Sides']} onSave={noop} onClose={noop} />,
    },
    {
      name: 'MenuItemModal(new)',
      el: <MenuItemModal isOpen={true} product={null} inventory={mockStock} categories={['Burgers']} onSave={noop} onClose={noop} />,
    },
    {
      name: 'PaymentModal',
      el: <PaymentModal order={mockOrders[0]} cashier="Admin" onClose={noop} onConfirm={noop} />,
    },
    { name: 'InventoryModal', el: <InventoryModal item={mockStock[0]} onSave={noop} onClose={noop} /> },
    {
      name: 'ReceiptModal',
      el: (
        <ReceiptModal
          order={mockOrders[1]}
          onClose={noop}
          notify={noop}
          business={mockBusiness}
          cashier="Admin"
        />
      ),
    },
  ]

  for (const c of cases) {
    await renderOnce(c.name, c.el, report)
  }
}

async function renderOnce(name: string, el: React.ReactElement, report: (r: TestResult) => void): Promise<void> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  let root: Root | null = null
  const captured: string[] = []
  const origError = console.error
  const origWarn = console.warn
  console.error = (...args: unknown[]) => {
    captured.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(' '))
  }
  console.warn = (...args: unknown[]) => {
    captured.push('WARN: ' + args.map((a) => String(a)).join(' '))
  }

  try {
    root = createRoot(container)
    await new Promise<void>((resolve) => {
      root!.render(<Boundary name={name} report={report}>{el}</Boundary>)
      // let effects + render-phase state adjustments flush
      setTimeout(resolve, 30)
    })
  } catch (e) {
    report({ name, ok: false, error: 'THROW: ' + String((e as Error).message || e), htmlLength: container.innerHTML.length })
    console.error = origError
    console.warn = origWarn
    if (root) root.unmount()
    container.remove()
    return
  }

  const html = container.innerHTML
  console.error = origError
  console.warn = origWarn

  // White-screen detection: no meaningful content rendered
  const meaningful = html.length > 50 && !html.includes('Boundary')
  // Filter out benign React dev warnings about act() etc.; keep real errors
  const realErrors = captured.filter(
    (m) =>
      !/not wrapped in act|ReactDOM.render is no longer supported|Each child in a list should have a unique "key"/.test(m)
  )

  let error: string | null = null
  if (!meaningful) {
    error = 'WHITE SCREEN: container HTML length=' + html.length
  } else if (realErrors.length > 0) {
    error = realErrors.join(' | ')
  }

  report({ name, ok: error === null, error, htmlLength: html.length })

  if (root) root.unmount()
  container.remove()
}
