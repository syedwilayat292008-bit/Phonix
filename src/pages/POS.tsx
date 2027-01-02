import React, { useMemo, useState, useEffect, useCallback } from 'react'
import {
  ArrowUpRight,
  ChefHat,
  ChevronDown,
  Clock3,
  Flame,
  MessageSquare,
  Minus,
  MoreHorizontal,
  PackageOpen,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  Utensils,
  WalletCards,
  X,
  Sparkles,
  Gift,
  Tag,
  Phone,
  User,
  MapPin,
} from 'lucide-react'
import type { CartItem, KitchenOrder, MenuVariant, Product, RecipeIngredient } from '../lib/data'
import { money, normalizeProduct } from '../lib/data'
import { STORAGE_KEYS, readStorage } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'
import { MenuIcon } from '../components/MenuIcon'
import {
  printThermalKOT,
  printThermalReceipt,
  PrintBusinessProfile,
  ThermalPaperSize,
} from '../utils/print'

// ─── Dynamic Price Resolution Helpers ─────────────────────────────────────────

function getVariantPrice(baseProduct: Product, variant: MenuVariant): number {
  if (!variant) return baseProduct?.price ?? baseProduct?.basePrice ?? 0

  if (typeof variant.price === 'number' && variant.price > 0) {
    return variant.price
  }

  const base = typeof baseProduct?.price === 'number' ? baseProduct.price : (baseProduct?.basePrice ?? 0)
  const adj = typeof variant.priceAdjustment === 'number' ? variant.priceAdjustment : 0

  if (base + adj > 0) {
    return base + adj
  }

  if (adj > 0) {
    return adj
  }

  return base
}

function getProductCardPrice(product: Product): { text: string; amount: number; isFrom: boolean } {
  if (!product) return { text: money(0), amount: 0, isFrom: false }

  const base = typeof product.price === 'number' ? product.price : (product.basePrice ?? 0)

  if (product.variants && product.variants.length > 0) {
    const prices = product.variants
      .map((v: MenuVariant) => getVariantPrice(product, v))
      .filter((p: number) => p > 0)

    if (prices.length > 0) {
      const minPrice = Math.min(...prices)
      const maxPrice = Math.max(...prices)
      const isFrom = maxPrice > minPrice

      return {
        text: isFrom ? `From ${money(minPrice)}` : money(minPrice),
        amount: minPrice,
        isFrom,
      }
    }
  }

  return {
    text: money(base),
    amount: base,
    isFrom: false,
  }
}

/** Flavor options for a deal come from the product's own data — never hardcoded. */
function dealFlavorOptions(product: Product | null | undefined): string[] {
  if (!product) return []
  const fromDealItems = (product.dealItems ?? []).filter(Boolean)
  if (fromDealItems.length > 0) return fromDealItems
  return (product.variants ?? []).map(v => v.name).filter(Boolean)
}

// ─── Component Props ──────────────────────────────────────────────────────────

type Props = {
  menuProducts?: Product[]
  tableOptions?: string[]
  cart?: CartItem[]
  tax?: number
  discount?: number
  subtotal?: number
  grandTotal?: number
  orders?: KitchenOrder[]
  selectedTable?: string
  guests?: number
  onTable?: (table: string) => void
  onGuests?: (guests: number) => void
  onAdd?: (p: Product) => void
  onQty?: (id: number | string, n: number) => void
  onUpdateCartItem?: (id: number | string, updater: (item: CartItem) => CartItem) => void
  onSetCart?: (items: CartItem[]) => void
  onTax?: (n: number) => void
  onDiscount?: (n: number) => void
  onTransfer?: () => void
  onReceipt?: (o: KitchenOrder) => void
  notify?: (s: string) => void
}

// ─── POS Terminal Component ───────────────────────────────────────────────────

export function POSTerminal({
  menuProducts: initialMenuProducts = [],
  tableOptions: propTableOptions,
  cart = [],
  tax = 0,
  discount = 0,
  subtotal = 0,
  grandTotal = 0,
  orders = [],
  selectedTable = 'Pickup',
  guests = 1,
  onTable = () => {},
  onGuests = () => {},
  onAdd = () => {},
  onQty = () => {},
  onUpdateCartItem = () => {},
  onSetCart = () => {},
  onTax = () => {},
  onDiscount = () => {},
  onTransfer = () => {},
  onReceipt = () => {},
  notify = (msg: string) => console.log(msg),
}: Props) {
  const [internalProducts, setInternalProducts] = useState<Product[]>(initialMenuProducts)
  const [internalTables, setInternalTables] = useState<string[]>([])
  const [businessProfile, setBusinessProfile] = useState<PrintBusinessProfile>({
    name: '',
    tagline: '',
    address: '',
    phone: '',
    taxNumber: '',
    currency: 'PKR',
    logoUrl: '',
  })
  const [paperSize, setPaperSize] = useState<ThermalPaperSize>('80mm')
  const [takeawayToken, setTakeawayToken] = useState<number>(() => Math.floor(10 + Math.random() * 89))

  const [category, setCategory] = useState('All menu')
  const [search, setSearch] = useState('')
  const [orderMenu, setOrderMenu] = useState(false)
  const [showRecent, setShowRecent] = useState(false)
  // Mobile view toggle: show the catalog by default; switch to the cart
  // when the cashier wants to review/checkout. Desktop shows both side-by-side.
  const [mobileView, setMobileView] = useState<'catalog' | 'cart'>('catalog')
  const [showBills, setShowBills] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)

  // Selection Modals & Notes
  const [variantProduct, setVariantProduct] = useState<Product | null>(null)
  const [dealModalProduct, setDealModalProduct] = useState<Product | null>(null)
  const [dealSelectedFlavor, setDealSelectedFlavor] = useState('')
  const [editingNoteItem, setEditingNoteItem] = useState<CartItem | null>(null)
  const [itemNoteText, setItemNoteText] = useState('')

  // Delivery & Customer metadata
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')

  // ── Dynamic Storage Hydration ───────────────────────────────────────────────

  const loadStoredData = useCallback(() => {
    // 1. Business Profile (canonical key first, legacy key for old installs)
    const storedProfile = readStorage<Record<string, unknown> | null>(
      STORAGE_KEYS.PROFILE,
      null,
      STORAGE_KEYS.PROFILE_LEGACY
    )
    if (storedProfile) {
      const parsed = storedProfile
      setBusinessProfile({
        name: String(parsed.companyName || parsed.name || ''),
        tagline: String(parsed.tagline || parsed.restaurantType || ''),
        address: String(parsed.address || ''),
        phone: String(parsed.phone || ''),
        taxNumber: String(parsed.taxNumber || parsed.ntn || ''),
        currency: String(parsed.currency || 'PKR'),
        receiptFooterMessage: String(parsed.receiptFooter || ''),
        logoUrl: String(parsed.logo || ''),
      })
    }

    // 2. Menu Products
    try {
      const storedMenu =
        localStorage.getItem(STORAGE_KEYS.MENU) ||
        localStorage.getItem('phoenix_menu') ||
        localStorage.getItem(STORAGE_KEYS.MENU_LEGACY)

      if (storedMenu) {
        const parsedMenu: unknown = JSON.parse(storedMenu)
        if (Array.isArray(parsedMenu) && parsedMenu.length > 0) {
          setInternalProducts(parsedMenu.map((p, idx) => normalizeProduct(p, idx)))
        }
      } else if (initialMenuProducts && initialMenuProducts.length > 0) {
        setInternalProducts(initialMenuProducts)
      }
    } catch (e) {
      console.error('Error loading dynamic menu products:', e)
    }

    // 3. Floor Plan / Tables
    try {
      const storedTables = readStorage<unknown[] | null>(
        STORAGE_KEYS.TABLES,
        null,
        STORAGE_KEYS.TABLES_LEGACY
      )
      if (storedTables && storedTables.length > 0) {
        const tableNames = storedTables
          .map(t => (typeof t === 'string' ? t.trim() : String((t as { name?: string })?.name || '').trim()))
          .filter(name => name && name.length > 0)

        if (tableNames.length > 0) {
          setInternalTables(tableNames)
        }
      }
    } catch (e) {
      console.error('Error loading dynamic tables:', e)
    }
  }, [initialMenuProducts])

  // Hydrate menu products on mount / when upstream products change. Render-phase
  // state adjustment (tracked via state, not a ref) to avoid both
  // setState-in-effect and refs-during-render.
  const [hydratedProducts, setHydratedProducts] = useState<typeof initialMenuProducts | null>(null)
  if (hydratedProducts !== initialMenuProducts) {
    setHydratedProducts(initialMenuProducts)
    if (initialMenuProducts && initialMenuProducts.length > 0) {
      setInternalProducts(initialMenuProducts)
    } else {
      loadStoredData()
    }
  }

  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getMenu, subscribe } = usePhoenixSync()

  // Hydrate / refresh the catalog from the shared menu database.
  const syncMenu = useCallback(() => {
    getMenu().then((items) => {
      if (items && items.length > 0) {
        setInternalProducts(items.map((p, idx) => normalizeProduct(p, idx)))
      }
    })
  }, [getMenu])

  useEffect(() => {
    syncMenu()
    // Reload the catalog when stock changes propagate via the sync layer.
    const unsub = subscribe('stock:updated', syncMenu)
    return unsub
  }, [syncMenu, subscribe])

  useEffect(() => {
    const handleSync = () => loadStoredData()
    window.addEventListener('storage', handleSync)
    window.addEventListener('phoenix:database-updated', handleSync)
    return () => {
      window.removeEventListener('storage', handleSync)
      window.removeEventListener('phoenix:database-updated', handleSync)
    }
  }, [loadStoredData])

  // ── Sanitized Clean Tables ──────────────────────────────────────────────────

  const tableOptions = useMemo<string[]>(() => {
    const source =
      propTableOptions && propTableOptions.length > 0
        ? propTableOptions
        : internalTables && internalTables.length > 0
        ? internalTables
        : ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Table 5', 'Table 6', 'Pickup', 'Delivery']

    const cleaned = source
      .map((t: string | { name?: string }) => (typeof t === 'string' ? t.trim() : (t?.name || '').trim()))
      .filter((t: string) => t && t.length > 0 && t !== 'undefined' && t !== 'null')

    const unique = Array.from(new Set(cleaned))

    if (!unique.includes('Pickup')) unique.push('Pickup')
    if (!unique.includes('Delivery')) unique.push('Delivery')

    return unique
  }, [propTableOptions, internalTables])

  // ── Derived Products & Categories ───────────────────────────────────────────

  const effectiveProducts = useMemo(() => {
    if (internalProducts && internalProducts.length > 0) return internalProducts
    if (initialMenuProducts && initialMenuProducts.length > 0) return initialMenuProducts
    return []
  }, [internalProducts, initialMenuProducts])

  const quickExtras = useMemo(() => {
    return effectiveProducts.filter((p) => {
      const cat = (p.category || '').toLowerCase()
      const name = (p.name || '').toLowerCase()
      return (
        p.itemType === 'extra' ||
        cat.includes('extra') ||
        cat.includes('sauce') ||
        cat.includes('topping') ||
        cat.includes('dip') ||
        name.includes('cheese slice') ||
        name.includes('garlic mayo') ||
        name.includes('jalapenos')
      )
    })
  }, [effectiveProducts])

  const categories = useMemo(() => {
    const active = effectiveProducts.filter((p) => p && p.active !== false)
    const set = new Set<string>()
    active.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim())
    })
    return ['All menu', ...Array.from(set)]
  }, [effectiveProducts])

  const shownProducts = useMemo(() => {
    const query = search.trim().toLowerCase()
    return effectiveProducts.filter((p) => {
      if (!p || p.active === false) return false
      const matchesCategory = category === 'All menu' || p.category === category
      if (!matchesCategory) return false
      if (!query) return true

      const nameMatch = p.name ? p.name.toLowerCase().includes(query) : false
      const skuMatch = p.sku ? p.sku.toLowerCase().includes(query) : false
      const descMatch = p.description ? p.description.toLowerCase().includes(query) : false
      const dealMatch = p.dealItems ? p.dealItems.some((di: string) => di.toLowerCase().includes(query)) : false
      return nameMatch || skuMatch || descMatch || dealMatch
    })
  }, [effectiveProducts, category, search])

  // ── Guarded table-switch: load an existing open bill or clear the cart ──
  // Prevents the "Maximum update depth exceeded" crash by NOT setting the
  // cart unconditionally. Only acts on real dine-in tables; Takeaway/Pickup
  // and empty selections leave the cart untouched. When an open bill exists
  // for the table, its items are mapped back to CartItem shape (via product
  // lookup); otherwise the cart is cleared only if it is non-empty.
  useEffect(() => {
    if (!selectedTable || selectedTable === 'Takeaway' || selectedTable === 'Pickup') {
      return
    }
    const existingOrder = orders.find(
      (o) =>
        o.table?.toLowerCase() === selectedTable.toLowerCase() &&
        o.paymentStatus !== 'Paid' &&
        o.status !== 'Cancelled'
    )
    if (existingOrder && existingOrder.items && existingOrder.items.length > 0) {
      const mapped: CartItem[] = existingOrder.items.map((oi) => {
        const product = effectiveProducts.find(
          (p) => p.name === oi.name || String(p.id) === String(oi.productId ?? '')
        )
        return {
          ...(product || {
            id: oi.productId ?? oi.name,
            name: oi.name,
            category: oi.category || '',
            price: oi.unitPrice || 0,
            basePrice: oi.unitPrice || 0,
          }),
          qty: oi.qty || 1,
          note: oi.note,
          station: oi.station,
          variantName: oi.variantName,
          category: oi.category || (product?.category || ''),
          selectedFlavors: oi.selectedFlavors,
        } as CartItem
      })
      onSetCart(mapped)
    } else if (cart && cart.length > 0) {
      onSetCart([])
    }
  }, [selectedTable, orders, onSetCart, cart, effectiveProducts])

  // ── Active Bills & Tables State ─────────────────────────────────────────────

  const openOrdersCount = useMemo(() => {
    return (orders || []).filter((o) => o.paymentStatus !== 'Paid').length
  }, [orders])

  const activeTablesMap = useMemo(() => {
    const map = new Set<string>()
    ;(orders || []).forEach((o) => {
      if (o.paymentStatus !== 'Paid' && o.table) map.add(o.table)
    })
    return map
  }, [orders])

  const isTakeaway = useMemo(() => {
    const t = (selectedTable || '').toLowerCase()
    return t.includes('pickup') || t.includes('takeaway')
  }, [selectedTable])

  const isDelivery = useMemo(() => {
    return (selectedTable || '').toLowerCase().includes('delivery')
  }, [selectedTable])

  // Service Mode Switcher
  const setOrderType = (type: 'Dine-In' | 'Takeaway' | 'Delivery') => {
    if (type === 'Dine-In') {
      const firstTable =
        tableOptions.find(
          (t) =>
            !t.toLowerCase().includes('pickup') &&
            !t.toLowerCase().includes('takeaway') &&
            !t.toLowerCase().includes('delivery')
        ) || 'Table 1'
      onTable(firstTable)
      onGuests(Math.max(1, guests || 2))
    } else if (type === 'Takeaway') {
      const pickupTable =
        tableOptions.find((t) => t.toLowerCase().includes('pickup') || t.toLowerCase().includes('takeaway')) ||
        'Pickup'
      onTable(pickupTable)
      onGuests(1)
    } else if (type === 'Delivery') {
      const deliveryTable = tableOptions.find((t) => t.toLowerCase().includes('delivery')) || 'Delivery'
      onTable(deliveryTable)
      onGuests(1)
    }
  }

  const handleClearCart = () => {
    cart.forEach((item) => onQty(item.id, -item.qty))
    setOrderMenu(false)
    notify('Current order cleared')
  }

  const handleSaveItemNote = () => {
    if (!editingNoteItem) return
    const itemName = editingNoteItem.name
    const note = itemNoteText.trim()
    onUpdateCartItem(editingNoteItem.id, (item) => ({ ...item, note }))
    setEditingNoteItem(null)
    setItemNoteText('')
    notify(`Note saved for ${itemName}`)
  }

  // Handle Product Click
  const handleProductClick = (product: Product) => {
    if (!product) return

    const isDeal =
      product.itemType === 'deal' ||
      product.category?.toLowerCase().includes('deal') ||
      (product.dealItems && product.dealItems.length > 0)

    if (isDeal) {
      setDealModalProduct(product)
      setDealSelectedFlavor(dealFlavorOptions(product)[0] ?? '')
      return
    }

    if (product.variants && product.variants.length > 1) {
      setVariantProduct(product)
      return
    }

    onAdd(product)
  }

  // Confirm Deal Addition
  const handleConfirmDeal = () => {
    if (!dealModalProduct) return
    const dealPrice = Number(dealModalProduct.price || dealModalProduct.basePrice || 0)
    const flavor = dealSelectedFlavor.trim()

    onAdd({
      ...dealModalProduct,
      id: dealModalProduct.id,
      name: flavor ? `${dealModalProduct.name} (${flavor})` : dealModalProduct.name,
      price: dealPrice,
      selectedFlavors: flavor ? [flavor] : [],
    })

    notify(`Added ${dealModalProduct.name}`)
    setDealModalProduct(null)
    setDealSelectedFlavor('')
  }

  // ─── PRINT HANDLERS ─────────────────────────────────────────────────────────

  // 1. Direct Print KOT
  const handleDirectPrintKOT = async () => {
    if (!cart.length) {
      notify('Cart is empty. Add items before printing KOT.')
      return
    }

    setIsPrinting(true)
    try {
      await printThermalKOT({
        paperSize,
        businessName: businessProfile.name,
        orderNumber: `ORD-${Date.now().toString().slice(-4)}`,
        tokenNumber: Math.floor(10 + Math.random() * 89),
        orderType: isTakeaway ? 'Takeaway' : isDelivery ? 'Delivery' : 'Dine-In',
        tableNumber: selectedTable,
        dateTime: new Date(),
        items: cart.map((item) => ({
          id: String(item.id),
          name: item.name,
          variant: item.variantName,
          quantity: item.qty,
          unitPrice: item.price,
          totalPrice: item.price * item.qty,
          kitchenNotes: item.note,
        })),
        specialInstructions: `${guests} Guest(s) • Service: ${selectedTable}${
          isDelivery && deliveryAddress ? ` • Addr: ${deliveryAddress}` : ''
        }`,
      })
      notify('Kitchen Order Ticket (KOT) sent to printer')
    } catch (err) {
      console.error('KOT Print failed:', err)
      notify('Failed to print KOT. Check printer.')
    } finally {
      setIsPrinting(false)
    }
  }

  // 2. Transfer to Kitchen
  const handleTransferClick = () => {
    if (!cart.length) return
    onTransfer()
  }

  // 3. Quick Thermal Receipt for Served Table
  const handleQuickPrintOrderReceipt = async (order: KitchenOrder, e: React.MouseEvent) => {
    e.stopPropagation()
    setIsPrinting(true)
    try {
      await printThermalReceipt({
        paperSize,
        business: businessProfile,
        invoiceNumber: `INV-${order.id}`,
        orderNumber: String(order.id),
        orderType: order.table.toLowerCase().includes('pickup') ? 'takeaway' : 'dine-in',
        tableNumber: order.table,
        dateTime: order.paidTimestamp
          ? new Date(order.paidTimestamp)
          : new Date(order.timestamp ?? order.createdAt),
        items: order.items.map(it => ({
          id: String(it.productId ?? it.name),
          name: it.name,
          quantity: it.qty,
          unitPrice: it.unitPrice || 0,
          totalPrice: (it.unitPrice || 0) * it.qty,
          kitchenNotes: it.note,
        })),
        subtotal: order.subtotal || order.total,
        discountAmount: order.discountAmount || 0,
        taxAmount: order.taxAmount || 0,
        total: order.total,
        paymentMethod: order.paymentMethod || 'Cash',
      })
      notify(`Receipt printed for Table: ${order.table}`)
    } catch (err) {
      console.error('Quick Receipt Print failed:', err)
      notify('Error printing receipt')
    } finally {
      setIsPrinting(false)
    }
  }

  return (
    <div className="flex h-[calc(100dvh-150px)] w-full flex-col overflow-hidden bg-[#f4f7f5] p-3 text-[#142824] md:h-[calc(100vh-56px)] md:flex-row">
      {/* Mobile view toggle (catalog / cart). Hidden on desktop where both show. */}
      <div className="mb-3 flex shrink-0 gap-1.5 rounded-2xl border border-[#dce5e0] bg-white p-1.5 shadow-sm md:hidden">
        <button
          type="button"
          onClick={() => setMobileView('catalog')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
            mobileView === 'catalog'
              ? 'bg-[#173b35] text-white shadow-sm'
              : 'text-[#61766f] hover:bg-[#edf2ef]'
          }`}
        >
          <Tag size={14} /> Catalog
          {shownProducts.length > 0 && (
            <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#ec6428] px-1 text-[9px] text-white">
              {shownProducts.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setMobileView('cart')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
            mobileView === 'cart'
              ? 'bg-[#f36b2b] text-white shadow-sm'
              : 'text-[#61766f] hover:bg-[#edf2ef]'
          }`}
        >
          <ShoppingBag size={14} /> Cart
          {cart.length > 0 && (
            <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#173b35] px-1 text-[9px] text-white">
              {cart.length}
            </span>
          )}
        </button>
      </div>
      {/* ══════════════════════════════════════════════════════════════════════
          LEFT PANEL: Order Cart & Pinned Checkout (Fixed 380px on desktop)
          ══════════════════════════════════════════════════════════════════════ */}
      <section className={`flex w-full flex-col overflow-hidden rounded-2xl border border-[#dce5e0] bg-white shadow-sm ${mobileView === 'cart' ? 'flex' : 'hidden'} flex-1 md:h-auto md:flex md:w-[360px] lg:w-[380px] xl:w-[400px]`}>
        {/* Top Header & Paper Toggle */}
        <div className="flex items-center justify-between border-b border-[#edf1ef] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-[#fff2ec] text-[#ec6428]">
              <ShoppingBag size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#142824]">Current Order</h2>
              <p className="text-[11px] font-bold text-[#839590]">
                {isTakeaway ? 'Takeaway / Pickup' : isDelivery ? 'Home Delivery' : `Dine-In • ${selectedTable}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaperSize((s) => (s === '80mm' ? '58mm' : '80mm'))}
              title="Click to toggle between 80mm and 58mm thermal receipt"
              className="rounded-lg border border-[#dfe6e2] bg-[#f8faf9] px-2 py-1 text-[11px] font-black text-[#4f6761] hover:bg-[#eef2f0]"
            >
              {paperSize}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setOrderMenu(!orderMenu)}
                className="grid h-8 w-8 place-items-center rounded-xl bg-[#f3f6f4] text-[#78908b] hover:bg-[#e7ece9] hover:text-[#173b35]"
              >
                <MoreHorizontal size={16} />
              </button>

              {orderMenu && (
                <div className="absolute right-0 top-10 z-30 w-44 rounded-xl border border-[#dfe6e2] bg-white p-1.5 shadow-xl animate-fadeIn">
                  <button
                    type="button"
                    onClick={handleClearCart}
                    disabled={!cart.length}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#d25742] hover:bg-[#fff1ee] disabled:opacity-40"
                  >
                    <Trash2 size={14} /> Clear all items
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Order Mode Switcher */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-[#edf1ef] bg-[#fafcfb] p-2">
          <button
            type="button"
            onClick={() => setOrderType('Dine-In')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              !isTakeaway && !isDelivery ? 'bg-[#173b35] text-white shadow-sm' : 'text-[#61766f] hover:bg-[#edf2ef]'
            }`}
          >
            <Utensils size={13} /> Dine-In
          </button>
          <button
            type="button"
            onClick={() => setOrderType('Takeaway')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              isTakeaway ? 'bg-[#ec6428] text-white shadow-sm' : 'text-[#61766f] hover:bg-[#edf2ef]'
            }`}
          >
            <ShoppingBag size={13} /> Pickup
          </button>
          <button
            type="button"
            onClick={() => setOrderType('Delivery')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              isDelivery ? 'bg-[#2b6cb0] text-white shadow-sm' : 'text-[#61766f] hover:bg-[#edf2ef]'
            }`}
          >
            <Truck size={13} /> Delivery
          </button>
        </div>

        {/* Table & Guest / Delivery Info Row */}
        <div className="border-b border-[#edf1ef] bg-white px-3 py-2.5">
          {!isTakeaway && !isDelivery ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="relative block">
                <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wider text-[#7c8f8a]">Table</span>
                <select
                  value={selectedTable}
                  onChange={(event) => onTable(event.target.value)}
                  className="w-full appearance-none rounded-xl bg-[#f3f6f4] px-3 py-2 pr-8 text-xs font-black text-[#173b35] outline-none"
                >
                  {tableOptions
                    .filter((t) => !t.toLowerCase().includes('pickup') && !t.toLowerCase().includes('delivery'))
                    .map((table) => {
                      const isOccupied = activeTablesMap.has(table)
                      return (
                        <option key={table} value={table}>
                          {table} {isOccupied ? '• (Open Bill)' : ''}
                        </option>
                      )
                    })}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-7 text-[#70847e]" />
              </label>

              <label className="relative block">
                <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wider text-[#7c8f8a]">Guests</span>
                <select
                  value={guests}
                  onChange={(event) => onGuests(Number(event.target.value))}
                  className="w-full appearance-none rounded-xl bg-[#f3f6f4] px-3 py-2 pr-8 text-xs font-black text-[#173b35] outline-none"
                >
                  {Array.from({ length: 20 }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1} Guest{index ? 's' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-7 text-[#70847e]" />
              </label>
            </div>
          ) : isDelivery ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wider text-[#7c8f8a]">Phone</span>
                <div className="flex items-center gap-1.5 rounded-xl bg-[#f3f6f4] px-2.5 py-1.5">
                  <Phone size={12} className="text-[#889b96]" />
                  <input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full bg-transparent text-xs font-bold text-[#173b35] outline-none placeholder:text-[#aab6b3]"
                  />
                </div>
              </div>
              <div>
                <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wider text-[#7c8f8a]">Address</span>
                <div className="flex items-center gap-1.5 rounded-xl bg-[#f3f6f4] px-2.5 py-1.5">
                  <MapPin size={12} className="text-[#889b96]" />
                  <input
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="House / Street / Area"
                    className="w-full bg-transparent text-xs font-bold text-[#173b35] outline-none placeholder:text-[#aab6b3]"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-[#f3f6f4] px-3 py-2 text-xs font-bold text-[#556e67]">
              <span className="flex items-center gap-1.5">
                <User size={13} className="text-[#ec6428]" /> Counter Takeaway
              </span>
              <button
                type="button"
                onClick={() => setTakeawayToken(Math.floor(10 + Math.random() * 89))}
                title="Click to re-roll token number"
                className="rounded-md bg-white px-2 py-0.5 font-black text-[#173b35] shadow-sm hover:bg-[#f3f6f4]"
              >
                Token #{takeawayToken}
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Cart Items List */}
        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {cart.length > 0 ? (
            cart.map((item) => (
              <div
                key={item.id}
                className="group flex flex-col rounded-xl border border-[#edf2ef] bg-[#fbfcfb] p-2.5 transition hover:border-[#dfe6e2] hover:bg-white"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#d65c25] ${
                      item.tone || 'bg-[#fff1e8]'
                    }`}
                  >
                    <MenuIcon category={item.category} station={item.station} size={20} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-[#142824]">{item.name}</p>
                    <p className="text-xs font-extrabold text-[#ec6428]">{money(item.price ?? 0)}</p>
                  </div>

                  {/* Steppers */}
                  <div className="flex items-center rounded-xl border border-[#dfe6e2] bg-white p-0.5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => onQty(item.id, -1)}
                      className="grid h-7 w-7 place-items-center rounded-lg text-[#78908b] hover:bg-[#eef2f0] hover:text-[#d25742]"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-6 text-center text-xs font-black text-[#142824]">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => onQty(item.id, 1)}
                      className="grid h-7 w-7 place-items-center rounded-lg bg-[#173b35] text-white hover:bg-[#122e29]"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>

                {/* Notes & Sub-total */}
                <div className="mt-1.5 flex items-center justify-between border-t border-dashed border-[#edf2ef] pt-1.5 text-[11px]">
                  {item.note ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteItem(item)
                        setItemNoteText(item.note || '')
                      }}
                      className="truncate font-bold text-[#bc6b41] hover:underline"
                    >
                      ↳ Note: {item.note}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteItem(item)
                        setItemNoteText('')
                      }}
                      className="flex items-center gap-1 font-semibold text-[#8fa09b] hover:text-[#ec6428]"
                    >
                      <MessageSquare size={11} /> + Add note
                    </button>
                  )}
                  <span className="font-black text-[#173b35]">{money((item.price ?? 0) * item.qty)}</span>
                </div>
              </div>
            ))
          ) : (
            <div className="grid h-full min-h-[140px] place-items-center text-center">
              <div>
                <PackageOpen size={32} className="mx-auto text-[#aab7b3]" />
                <p className="mt-2 text-xs font-black text-[#61766f]">Your order is empty</p>
                <p className="mt-0.5 text-[11px] text-[#9aa9a5]">Tap catalog items or deals to add</p>
              </div>
            </div>
          )}
        </div>

        {/* Quick Extras Bar */}
        {quickExtras.length > 0 && (
          <div className="border-t border-[#edf1ef] bg-[#fafcfb] px-3 py-2">
            <span className="flex items-center gap-1 text-[10px] font-black uppercase text-[#173b35]">
              <Sparkles size={12} className="text-[#f36b2b]" /> Quick Extras
            </span>
            <div className="hide-scrollbar mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
              {quickExtras.slice(0, 8).map((extra) => (
                <button
                  type="button"
                  key={extra.id}
                  onClick={() => onAdd(extra)}
                  className="shrink-0 rounded-lg border border-[#dce5e1] bg-white px-2 py-1 text-left text-[11px] font-bold text-[#172624] shadow-sm hover:border-[#f36b2b] hover:bg-[#fff8f5]"
                >
                  <span>{extra.name}</span>
                  <span className="ml-1 font-black text-[#f36b2b]">
                    +{money(extra.price || extra.basePrice || 0)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pinned Totals & Action Controls */}
        <div className="border-t border-[#edf1ef] bg-[#fbfcfb] p-3.5">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[#758983]">
              <span>Subtotal</span>
              <span className="font-extrabold text-[#314b45]">{money(subtotal)}</span>
            </div>

            {/* Tax */}
            <div className="flex items-center justify-between text-[#758983]">
              <label htmlFor="tax-input">Tax</label>
              <div className="flex items-center gap-1">
                <input
                  id="tax-input"
                  type="number"
                  min="0"
                  max="100"
                  value={tax}
                  onChange={(e) => onTax(Math.max(0, Number(e.target.value)))}
                  className="w-12 rounded-lg border border-[#dfe6e2] bg-white px-1.5 py-0.5 text-right font-black text-[#173b35] outline-none focus:border-[#ec6428]"
                />
                <span className="font-bold">%</span>
              </div>
            </div>

            {/* Discount */}
            <div className="flex items-center justify-between text-[#758983]">
              <span>Discount</span>
              <div className="flex items-center gap-1">
                {[0, 5, 10, 15].map((disc) => (
                  <button
                    key={disc}
                    type="button"
                    onClick={() => onDiscount(disc)}
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-black transition ${
                      discount === disc ? 'bg-[#173b35] text-white' : 'bg-[#eef2f0] text-[#61766f]'
                    }`}
                  >
                    {disc}%
                  </button>
                ))}
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={discount}
                  onChange={(e) => onDiscount(Math.min(100, Math.max(0, Number(e.target.value))))}
                  className="w-12 rounded-lg border border-[#dfe6e2] bg-white px-1 py-0.5 text-right font-black text-[#173b35] outline-none focus:border-[#ec6428]"
                />
                <span className="font-bold">%</span>
              </div>
            </div>
          </div>

          <div className="my-2.5 flex items-end justify-between border-t border-dashed border-[#ccd7d2] pt-2">
            <span className="text-xs font-black text-[#142824]">Grand Total</span>
            <span className="text-xl font-black tracking-tight text-[#173b35]">
              {money(Math.max(0, grandTotal))}
            </span>
          </div>

          {/* Action Row */}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <button
              type="button"
              onClick={handleDirectPrintKOT}
              disabled={!cart.length || isPrinting}
              title="Print Kitchen Order Ticket (KOT) directly"
              className="flex items-center justify-center gap-1 rounded-xl border border-[#dfe6e2] bg-white px-3 py-2.5 text-xs font-extrabold text-[#173b35] shadow-sm hover:bg-[#f3f6f4] disabled:opacity-40"
            >
              <Printer size={15} />
              <span>KOT</span>
            </button>

            <button
              type="button"
              onClick={handleTransferClick}
              disabled={!cart.length}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#f36b2b] py-2.5 text-xs font-black text-white shadow-md shadow-[#f36b2b]/20 transition hover:bg-[#df5a20] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChefHat size={16} />
              <span>Send to Kitchen</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════════
          RIGHT PANEL: Menu Catalog Grid & Header (Takes remaining width)
          ══════════════════════════════════════════════════════════════════════ */}
      <section className={`mt-3 flex flex-1 flex-col overflow-hidden md:mt-0 md:ml-3 ${mobileView === 'catalog' ? 'flex' : 'hidden'} md:flex`}>
        {/* Top Control Bar */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#dce5e0] bg-white px-4 py-2.5 shadow-sm">
          <div className="flex items-center gap-2">
            <Tag size={16} className="text-[#ec6428]" />
            <h1 className="text-sm font-black tracking-tight text-[#142824]">POS Catalog</h1>
            <span className="rounded-full bg-[#f1f5f3] px-2 py-0.5 text-[11px] font-black text-[#526f68]">
              {shownProducts.length} Items
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Search Box */}
            <label className="flex w-52 items-center gap-2 rounded-xl border border-[#dfe6e2] bg-[#fbfcfb] px-3 py-1.5 text-[#839590] focus-within:border-[#ec6428] sm:w-64">
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes, deals, SKU..."
                className="w-full bg-transparent text-xs font-semibold text-[#243b36] outline-none placeholder:text-[#aab6b3]"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')}>
                  <X size={13} />
                </button>
              )}
            </label>

            {/* Top Sellers Trigger */}
            <button
              type="button"
              onClick={() => setShowRecent(true)}
              className="flex items-center gap-1 rounded-xl border border-[#dfe6e2] bg-white px-2.5 py-1.5 text-xs font-black text-[#173b35] hover:bg-[#f3f6f4]"
            >
              <Flame size={14} className="text-[#ec6428]" />
              <span>Rankings</span>
            </button>

            {/* Open Tabs / Ready to Bill Button */}
            <button
              type="button"
              onClick={() => setShowBills(true)}
              className="flex items-center gap-1.5 rounded-xl bg-[#173b35] px-3 py-1.5 text-xs font-black text-white shadow-sm hover:bg-[#122e29]"
            >
              <Receipt size={14} />
              <span>Open Tabs</span>
              {openOrdersCount > 0 && (
                <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#ec6428] px-1 text-[10px] font-black text-white">
                  {openOrdersCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Dynamic Category Tabs */}
        <div className="hide-scrollbar mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
          {categories.map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => setCategory(item)}
              className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                category === item
                  ? 'bg-[#173b35] text-white shadow-md shadow-[#173b35]/20'
                  : 'border border-[#dfe6e2] bg-white text-[#6b817b] hover:border-[#9bada8]'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {/* Maximized Responsive Menu Grid */}
        <div className="flex-1 overflow-y-auto pr-0.5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {shownProducts.map((product) => {
              const isDeal =
                product.itemType === 'deal' ||
                product.category?.toLowerCase().includes('deal') ||
                (product.dealItems && product.dealItems.length > 0)
              const hasVariants = product.variants && product.variants.length > 1
              const priceInfo = getProductCardPrice(product)

              return (
                <button
                  type="button"
                  key={product.id}
                  onClick={() => handleProductClick(product)}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                    isDeal
                      ? 'border-[#fcdcd0] hover:border-[#f36b2b]'
                      : 'border-[#dfe6e2] hover:border-[#f3a17c]'
                  }`}
                >
                  <div>
                    <div
                      className={`relative grid h-24 place-items-center overflow-hidden rounded-xl text-[#d65c25] ${
                        isDeal ? 'bg-[#fff3ec]' : product.tone || 'bg-[#fff1e8]'
                      }`}
                    >
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      ) : isDeal ? (
                        <Gift size={36} className="text-[#f36b2b] transition duration-300 group-hover:scale-110" />
                      ) : (
                        <MenuIcon
                          category={product.category}
                          station={product.station}
                          size={36}
                          className="transition duration-300 group-hover:scale-110"
                        />
                      )}

                      {isDeal && (
                        <span className="absolute left-2 top-2 rounded-md bg-[#f36b2b] px-1.5 py-0.5 text-[9px] font-black uppercase text-white shadow-sm">
                          DEAL
                        </span>
                      )}

                      <span className="absolute bottom-2 right-2 grid h-7 w-7 translate-y-1 place-items-center rounded-full bg-[#173b35] text-white opacity-0 shadow-md transition group-hover:translate-y-0 group-hover:opacity-100">
                        <Plus size={15} />
                      </span>
                    </div>

                    <div className="pt-2">
                      <p className="truncate text-xs font-black text-[#142824]">{product.name}</p>
                      <p className="mt-0.5 text-xs font-black text-[#ec6428]">{priceInfo.text}</p>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-[#8da09a]">
                    <span>
                      {isDeal
                        ? `${product.dealItems?.length || 0} Items`
                        : hasVariants
                        ? `${product.variants?.length} Sizes`
                        : product.category}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock3 size={11} />
                      {product.prep || '10m'}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Empty State */}
          {shownProducts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#c9d4d0] bg-white p-12 text-center shadow-sm">
              <PackageOpen className="mx-auto text-[#9baca7]" size={36} />
              <p className="mt-3 text-sm font-black text-[#142824]">
                {search || category !== 'All menu' ? 'No matching menu items' : 'No menu items configured'}
              </p>
              <p className="mt-1 text-xs text-[#899a95]">
                {search || category !== 'All menu'
                  ? 'Try resetting your search query or selecting another category.'
                  : 'Your catalog is empty. Add items from the Inventory & Menu page, or import a JSON backup.'}
              </p>

              {(search || category !== 'All menu') && (
                <div className="mt-4 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setCategory('All menu')
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#dfe6e2] bg-white px-3.5 py-2 text-xs font-black text-[#173b35] hover:bg-[#f3f6f4]"
                  >
                    <RotateCcw size={13} /> Clear Filters
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════════
          MODALS & DRAWERS
          ══════════════════════════════════════════════════════════════════════ */}

      {/* 1. Deal & Combo Customizer Modal */}
      {dealModalProduct && (
        <POSListModal
          title={`Configure Combo: ${dealModalProduct.name}`}
          onClose={() => setDealModalProduct(null)}
        >
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#e4ede9] bg-[#fafcfb] p-3.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#61766f]">
                Included in this Deal:
              </span>
              <ul className="mt-2 space-y-1.5 text-xs font-bold text-[#173b35]">
                {dealModalProduct.dealItems && dealModalProduct.dealItems.length > 0 ? (
                  dealModalProduct.dealItems.map((itemStr: string, idx: number) => (
                    <li key={idx} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#f36b2b]" />
                      <span>{itemStr}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs italic text-gray-400">Standard combo package</li>
                )}
              </ul>
            </div>

            {dealFlavorOptions(dealModalProduct).length > 0 && (
              <div>
                <label className="mb-1.5 block text-xs font-black uppercase text-[#536c65]">
                  Select Flavor:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {dealFlavorOptions(dealModalProduct).map((flavor) => (
                    <button
                      key={flavor}
                      type="button"
                      onClick={() => setDealSelectedFlavor(flavor)}
                      className={`rounded-xl border p-2.5 text-center text-xs font-black transition ${
                        dealSelectedFlavor === flavor
                          ? 'border-[#f36b2b] bg-[#fff5f0] text-[#f36b2b]'
                          : 'border-[#dfe6e2] bg-white text-[#526a63] hover:bg-[#f8faf9]'
                      }`}
                    >
                      {flavor}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#edf1ef] pt-3">
              <div>
                <span className="text-[10px] font-bold text-[#8da09a]">Deal Price</span>
                <p className="text-base font-black text-[#173b35]">
                  {money(dealModalProduct.price || dealModalProduct.basePrice || 0)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirmDeal}
                className="rounded-xl bg-[#f36b2b] px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-[#df5a20]"
              >
                Add Deal to Cart
              </button>
            </div>
          </div>
        </POSListModal>
      )}

      {/* 2. Variant Selector Modal (Sizes: S / M / L / XL) */}
      {variantProduct && (
        <POSListModal
          title={`Select Option: ${variantProduct.name}`}
          onClose={() => setVariantProduct(null)}
        >
          {variantProduct.variants?.map((variant: MenuVariant, idx: number) => {
            const finalPrice = getVariantPrice(variantProduct, variant)
            const multiplier = variant.recipeMultiplier || 1
            const safeCompositeId = (Number(variantProduct.id) || 1) * 1000 + (idx + 1)

            return (
              <button
                type="button"
                key={variant.id || idx}
                onClick={() => {
                  onAdd({
                    ...variantProduct,
                    id: safeCompositeId,
                    baseProductId: variantProduct.id,
                    variantName: variant.name,
                    name: `${variantProduct.name} — ${variant.name}`,
                    price: finalPrice,
                    recipeMultiplier: multiplier,
                    recipe: variantProduct.recipe?.map((ing: RecipeIngredient) => ({
                      ...ing,
                      quantity: ing.quantity * multiplier,
                    })),
                  })
                  setVariantProduct(null)
                }}
                className="flex w-full items-center justify-between border-b border-[#edf1ef] py-3 text-left last:border-0 hover:bg-[#f8faf9]"
              >
                <div>
                  <b className="block text-xs font-black text-[#142824]">{variant.name}</b>
                  <span className="mt-0.5 block text-[10px] font-bold text-[#839590]">
                    Recipe ratio × {multiplier}
                  </span>
                </div>
                <b className="text-xs font-black text-[#ec6428]">{money(finalPrice)}</b>
              </button>
            )
          })}
        </POSListModal>
      )}

      {/* 3. Sales Ranking Modal */}
      {showRecent && (
        <POSListModal title="Menu Sales Ranking" onClose={() => setShowRecent(false)}>
          {effectiveProducts
            .filter((product) => product.active !== false)
            .sort((a, b) => (b.sold || 0) - (a.sold || 0))
            .map((product) => {
              const priceInfo = getProductCardPrice(product)
              return (
                <button
                  type="button"
                  key={product.id}
                  onClick={() => {
                    handleProductClick(product)
                    notify(`${product.name} added to cart`)
                  }}
                  className="flex w-full items-center gap-3 border-b border-[#edf1ef] px-1 py-3 text-left last:border-0 hover:bg-[#f8faf9]"
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#d65c25] ${
                      product.tone || 'bg-[#fff1e8]'
                    }`}
                  >
                    <MenuIcon category={product.category} station={product.station} size={20} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-xs font-black text-[#142824]">{product.name}</span>
                    <span className="text-[10px] font-bold text-[#839590]">{product.sold || 0} sold</span>
                  </span>
                  <span className="text-xs font-black text-[#ec6428]">{priceInfo.text}</span>
                  <Plus size={15} className="text-[#173b35]" />
                </button>
              )
            })}
        </POSListModal>
      )}

      {/* 4. Open Tabs / Settle Bills Modal */}
      {showBills && (
        <POSListModal title="All Active Bills & Floor Tabs" onClose={() => setShowBills(false)}>
          {orders.filter((order) => order.paymentStatus !== 'Paid').length === 0 ? (
            <div className="p-8 text-center text-xs font-bold text-[#839590]">No active bills open</div>
          ) : (
            <div className="space-y-2">
              {orders
                .filter((order) => order.paymentStatus !== 'Paid')
                .map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between rounded-xl border border-[#edf1ef] bg-[#fafcfb] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            order.servedAt
                              ? 'bg-[#43b779]'
                              : order.status === 'Preparing'
                              ? 'bg-[#687bc4]'
                              : 'bg-[#efa33f]'
                          }`}
                        />
                        <p className="text-xs font-black text-[#142824]">
                          #{order.id} • {order.table}
                        </p>
                        <span className="rounded bg-[#eef2f0] px-1.5 py-0.5 text-[9px] font-bold text-[#4c635d]">
                          {order.servedAt ? 'SERVED' : order.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] font-bold text-[#849792]">
                        {order.items.length} item(s) • Total: {money(order.total)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => handleQuickPrintOrderReceipt(order, e)}
                        title="Print Thermal Bill"
                        className="rounded-lg border border-[#dfe6e2] bg-white p-2 text-[#173b35] hover:bg-[#f0f4f2]"
                      >
                        <Printer size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowBills(false)
                          onReceipt(order)
                        }}
                        className="flex items-center gap-1 rounded-lg bg-[#173b35] px-3 py-2 text-xs font-black text-white hover:bg-[#122e29]"
                      >
                        <WalletCards size={14} /> Settle
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </POSListModal>
      )}

      {/* 5. Kitchen Note Editor Modal */}
      {editingNoteItem && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#ec6428]">Kitchen note</p>
                <h2 className="mt-0.5 text-sm font-black text-[#142824]">{editingNoteItem.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingNoteItem(null)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#61766f]"
              >
                <X size={14} />
              </button>
            </div>

            <textarea
              value={itemNoteText}
              onChange={(e) => setItemNoteText(e.target.value)}
              placeholder="e.g. Extra spicy, No mayo, Separate pack..."
              className="h-24 w-full rounded-xl border border-[#dfe6e2] p-3 text-xs outline-none focus:border-[#ec6428]"
              autoFocus
            />

            <div className="mt-2 flex flex-wrap gap-1">
              {['Extra Spicy', 'Less Sauce', 'No Onion', 'Pack Separate', 'Crispy'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setItemNoteText((prev) => (prev ? `${prev}, ${preset}` : preset))}
                  className="rounded-md border border-[#e2e8e5] bg-[#f8faf9] px-2 py-0.5 text-[10px] font-bold text-[#516761] hover:bg-[#eaf0ec]"
                >
                  +{preset}
                </button>
              ))}
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingNoteItem(null)}
                className="flex-1 rounded-xl border border-[#dfe6e2] py-2.5 text-xs font-bold text-[#61766f]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveItemNote}
                className="flex-1 rounded-xl bg-[#173b35] py-2.5 text-xs font-black text-white"
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Reusable Modal Container ─────────────────────────────────────────────────

function POSListModal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-[#edf1ef] pb-2.5">
          <h2 className="text-sm font-black text-[#142824]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#61766f] hover:bg-[#e4ece8]"
          >
            <X size={14} />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto pr-1">{children}</div>
      </div>
    </div>
  )
}

export default POSTerminal