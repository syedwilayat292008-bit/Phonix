// ─── Navigation & Workspace ───────────────────────────────────────────────────

export type Page =
  | 'pos'
  | 'tables'
  | 'kitchen'
  | 'inventory'
  | 'invoices'
  | 'reports'
  | 'expenses'
  | 'staff'
  | 'shifts'

// ─── Business Profile ─────────────────────────────────────────────────────────

export type BusinessProfile = {
  companyName: string
  restaurantType: string
  phone: string
  address: string
  currency: string
  logo: string
  ownerName: string
  staffPin: string
  taxNumber?: string
  receiptFooter?: string
}

// ─── Staff & Permissions ──────────────────────────────────────────────────────

export type StaffRole = 'Admin' | 'Cashier' | 'Waiter' | 'Kitchen' | 'Inventory'

export type StaffMember = {
  id: number
  name: string
  role: StaffRole
  pin: string
  active: boolean
  permissions: Page[]
  color: string
}

// ─── Products & Inventory Recipes ─────────────────────────────────────────────

export type RecipeIngredient = {
  stockId: number
  name: string
  quantity: number
  unit: string
  unitCost: number
}

export type MenuVariant = {
  id: number
  name: string
  priceAdjustment: number
  recipeMultiplier: number
}

export type Product = {
  id: number
  name: string
  category: string
  price: number
  tone: string
  sold: number
  prep: number
  sku?: string
  description?: string
  station?: string
  active?: boolean
  recipe?: RecipeIngredient[]
  variants?: MenuVariant[]
  baseProductId?: number
  variantName?: string
  recipeMultiplier?: number
}

export type MenuRecipe = {
  id: number
  name: string
  category: string
  price: number
  prep: number
  sku: string
  description: string
  station: string
  taxCategory: string
  active: boolean
  ingredients: RecipeIngredient[]
  variants: MenuVariant[]
}

export type CartItem = Product & {
  qty: number
  notes?: string
}

// ─── Stock & Inventory ────────────────────────────────────────────────────────

export type StockItem = {
  id: number
  name: string
  category: string
  stock: number
  unit: string
  par: number
  cost: number
  supplier: string
}

// ─── Orders, Kitchen & Invoices ───────────────────────────────────────────────

export type KitchenStatus = 'Queued' | 'Preparing' | 'Ready' | 'Served' | 'Cancelled'
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Void' | 'Refunded'

export type OrderItem = {
  productId?: number
  name: string
  qty: number
  unitPrice?: number
  note?: string
}

export type KitchenOrder = {
  id: string
  receiptNumber?: string
  table: string
  guests?: number
  source: 'Takeaway' | 'Dine in' | 'Delivery' | string
  placed: string
  elapsed: number
  items: OrderItem[]
  status: KitchenStatus
  subtotal: number
  taxRate: number
  taxAmount: number
  discountRate: number
  discountAmount: number
  total: number
  paymentMethod?: 'Cash' | 'Card' | 'Online / QR' | 'Split' | string
  paymentReference?: string
  amountTendered?: number
  change?: number
  cashier?: string
  paymentStatus: PaymentStatus
  createdAt: number
  paidAt?: number | string
  paidTimestamp?: number
  servedAt?: string | number
  voidReason?: string
  refundReason?: string
}

// ─── Tables, Expenses & Operations ────────────────────────────────────────────

export type TableStatus = 'Available' | 'Occupied' | 'Reserved' | 'Cleaning'

export type DiningTable = {
  id: string
  name: string
  floor: 'Main Hall' | 'Patio' | 'Upper Floor' | string
  capacity: number
  status: TableStatus
  currentOrderId?: string
  occupiedSince?: number
  server?: string
}

export type ExpenseItem = {
  id: string
  title: string
  category: string
  amount: number
  date: string
  supplier?: string
  status: 'Paid' | 'Pending'
  recordedBy?: string
  notes?: string
}

export type SupplierItem = {
  id: string
  name: string
  contactPerson: string
  phone: string
  email?: string
  category: string
  balance: number
}

// ─── Initial Fallbacks ────────────────────────────────────────────────────────

export const products: Product[] = []
export const initialOrders: KitchenOrder[] = []
export const initialStock: StockItem[] = []

// ─── Formatting & Currency Helpers ────────────────────────────────────────────

export const currencySymbol = (code = 'USD'): string => {
  const map: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    PKR: 'Rs ',
    INR: '₹',
    BDT: '৳',
    AED: 'AED ',
    SAR: 'SAR ',
    CAD: 'C$',
    AUD: 'A$',
    JPY: '¥',
  }
  return map[code] || `${code} `
}

export const money = (value: number): string => {
  let currency = 'PKR'
  try {
    const saved = localStorage.getItem('phoenix-business-profile')
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed.currency) currency = parsed.currency
    }
  } catch {
    /* fallback to PKR/USD */
  }
  const cleanVal = typeof value === 'number' && !isNaN(value) ? value : 0
  return `${currencySymbol(currency)}${cleanVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}