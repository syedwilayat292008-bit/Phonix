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
  | 'settings'

/** Application display mode selected on first open. */
export type AppMode = 'simple' | 'default'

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
  id: number | string
  name: string
  role: StaffRole
  pin: string
  active: boolean
  permissions: Page[]
  color: string
  phone?: string
}

/** Canonical permission set granted to each role. */
export const staffRolePermissions: Record<StaffRole, Page[]> = {
  Admin: ['pos', 'tables', 'kitchen', 'inventory', 'reports', 'expenses', 'staff', 'shifts', 'invoices', 'settings'],
  Cashier: ['pos', 'tables', 'reports', 'shifts', 'invoices'],
  Waiter: ['pos', 'tables', 'kitchen'],
  Kitchen: ['kitchen'],
  Inventory: ['inventory', 'expenses'],
}

/** Default avatar color tokens for staff members. */
export const STAFF_AVATAR_COLORS = [
  'bg-[#173b35] text-white',
  'bg-[#fff0e8] text-[#d65c25]',
  'bg-[#edf1ff] text-[#5368ad]',
  'bg-[#fff5df] text-[#a46d15]',
  'bg-[#e8f6ed] text-[#28845a]',
  'bg-[#fde2e4] text-[#c9184a]',
  'bg-[#e2ece9] text-[#2c6e49]',
  'bg-[#ede0d4] text-[#7f4f24]',
]

/** Builds a staff member with role-appropriate defaults. */
export function makeStaffMember(
  id: number | string,
  name: string,
  role: StaffRole,
  overrides: Partial<StaffMember> = {}
): StaffMember {
  return {
    id,
    name,
    role,
    pin: overrides.pin ?? '1234',
    phone: overrides.phone ?? '',
    active: overrides.active ?? true,
    permissions: overrides.permissions ?? staffRolePermissions[role],
    color: overrides.color ?? STAFF_AVATAR_COLORS[0],
  }
}

// ─── Products & Inventory Recipes ─────────────────────────────────────────────

export type RecipeIngredient = {
  stockId?: number | string
  ingredientId?: number | string
  name?: string
  stockName?: string
  quantity: number
  unit: string
  unitCost?: number
}

export type MenuVariant = {
  id: number | string
  name: string
  priceAdjustment?: number
  price?: number
  recipeMultiplier: number
}

export type Product = {
  id: number | string
  name: string
  category: string
  price: number
  basePrice: number
  tone?: string
  sold?: number
  prep?: number
  sku?: string
  description?: string
  station?: string
  preparationStation?: string
  active?: boolean
  inStock?: boolean
  itemType?: 'dish' | 'deal' | 'extra'
  dealItems?: string[]
  recipe?: RecipeIngredient[]
  variants?: MenuVariant[]
  baseProductId?: number | string
  variantName?: string
  recipeMultiplier?: number
  selectedFlavors?: string[]
  image?: string
}

export type CartItem = Product & {
  qty: number
  note?: string
  notes?: string
}

// ─── Stock & Inventory ────────────────────────────────────────────────────────

export type StockItem = {
  id: number | string
  name: string
  category: string
  stock: number
  unit: string
  par: number
  cost: number
  supplier: string
  supplierContact?: string
}

// ─── Orders, Kitchen & Invoices ─────────────────────────────────────────────

export type KitchenStatus = 'Queued' | 'Pending' | 'Preparing' | 'Ready' | 'Served' | 'Cancelled'
/** Alias matching the order-lifecycle naming used by the sync layer. */
export type OrderStatus = KitchenStatus
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Void' | 'Refunded'

export type OrderItem = {
  productId?: number | string
  name: string
  qty: number
  unitPrice?: number
  totalPrice?: number
  note?: string
  station?: string
  variantName?: string
  category?: string
  selectedFlavors?: string[]
  extras?: Array<{ id?: string; name: string; price: number }>
  completed?: boolean
}

export type KitchenOrder = {
  id: string
  receiptNumber?: string
  invoiceNumber?: string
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
  tax?: number
  discountRate: number
  discountAmount: number
  discount?: number
  total: number
  paymentMethod?: 'Cash' | 'Card' | 'Online / QR' | 'Split' | string
  paymentReference?: string
  amountTendered?: number
  change?: number
  paidAmount?: number
  cashier?: string
  server?: string
  paymentStatus: PaymentStatus
  createdAt: number
  timestamp?: number
  paidAt?: number | string
  paidTimestamp?: number
  servedAt?: string | number
  serviceType?: string
  customerName?: string
  customerPhone?: string
  customerAddress?: string
  notes?: string
  voidReason?: string
  refundReason?: string
  refundedAt?: string
  refundedBy?: string
}

export type Invoice = {
  id: string
  orderId: string
  invoiceNumber: string
  createdAt: number
  date: string
  time: string
  table: string
  source: string
  cashier: string
  customerName?: string
  customerPhone?: string
  subtotal: number
  taxRate: number
  taxAmount: number
  discountRate: number
  discountAmount: number
  total: number
  amountTendered?: number
  changeAmount?: number
  paymentMethod: string
  paymentReference?: string
  status: 'Paid' | 'Refunded' | 'Cancelled'
  items: Array<{
    productId?: number | string
    name: string
    qty: number
    unitPrice: number
    totalPrice: number
    note?: string
  }>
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
  description?: string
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

// ─── Shifts & Cash Drawer ─────────────────────────────────────────────────────

export type ShiftRecord = {
  id: string
  opened: string
  closed: string
  staff: string
  sales: number
  orders: number
  expectedCash: number
  countedCash: number
  variance: number
  status: 'Closed' | 'Open'
  movementsCount: number
}

// ─── Initial Fallbacks ────────────────────────────────────────────────────────

export const products: Product[] = []
export const initialOrders: KitchenOrder[] = []
export const initialStock: StockItem[] = []

// ─── Menu Record Normalization ───────────────────────────────────────────────

/** Normalizes any stored menu record into the canonical Product shape. */
export function normalizeProduct(raw: unknown, idx: number): Product {
  const p = (raw ?? {}) as Record<string, unknown>
  const price = Number(p.price ?? p.basePrice ?? 0) || 0
  return {
    ...(p as Product),
    id: (p.id as number | string) ?? idx + 1,
    name: String(p.name ?? ''),
    category: String(p.category ?? 'General'),
    price,
    basePrice: Number(p.basePrice ?? price) || price,
    itemType: p.itemType as Product['itemType'],
    dealItems: Array.isArray(p.dealItems) ? (p.dealItems as string[]) : [],
    recipe: Array.isArray(p.recipe) ? (p.recipe as RecipeIngredient[]) : [],
    variants: Array.isArray(p.variants) ? (p.variants as MenuVariant[]) : [],
    active: p.active !== false,
  }
}

/** Normalizes any stored stock record (old or new schema) into StockItem. */
export function normalizeStockItem(raw: unknown, idx: number): StockItem {
  const p = (raw ?? {}) as Record<string, unknown>
  const stock = p.stock !== undefined ? Number(p.stock) : Number(p.currentStock ?? p.stockLevel ?? 0)
  const par = p.par !== undefined ? Number(p.par) : Number(p.minStock ?? p.parTarget ?? 0)
  const cost = p.cost !== undefined ? Number(p.cost) : Number(p.unitCost ?? p.costPerUnit ?? 0)
  return {
    id: (p.id as number | string) ?? `INV-${idx + 1}`,
    name: String(p.name ?? ''),
    category: String(p.category ?? 'General'),
    stock: Number.isFinite(stock) ? stock : 0,
    unit: String(p.unit ?? 'pcs'),
    par: Number.isFinite(par) ? par : 0,
    cost: Number.isFinite(cost) ? cost : 0,
    supplier: String(p.supplier ?? ''),
    supplierContact: p.supplierContact !== undefined ? String(p.supplierContact) : undefined,
  }
}

// ─── Formatting & Currency Helpers ────────────────────────────────────────────

export const currencySymbol = (code = 'PKR'): string => {
  const map: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    PKR: 'Rs.',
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
    // Prefer the canonical key, fall back to the legacy key for old installs.
    const saved =
      localStorage.getItem('phoenix_profile') || localStorage.getItem('phoenix-business-profile')
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed.currency) currency = parsed.currency
    }
  } catch {
    /* fallback to default currency */
  }
  const cleanVal = typeof value === 'number' && !isNaN(value) ? value : 0
  return `${currencySymbol(currency)}${cleanVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Builds the next sequential invoice number (e.g. INV-261001) from the
 * highest existing number for the current year. Deriving from max+1 (instead
 * of list length) guarantees uniqueness even after records are deleted.
 */
export const buildInvoiceNumber = (invoices: Invoice[], now: Date = new Date()): string => {
  const year = now.getFullYear().toString().slice(-2)
  let maxSeq = 1000
  for (const inv of invoices) {
    const match = /INV-(\d{2})(\d{4})/.exec(inv.invoiceNumber || inv.id || '')
    if (match && match[1] === year) {
      const seq = Number(match[2])
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq
    }
  }
  return `INV-${year}${String(maxSeq + 1).padStart(4, '0')}`
}
