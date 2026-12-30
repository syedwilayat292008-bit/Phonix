import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  Package,
  DollarSign,
  AlertTriangle,
  UtensilsCrossed,
  Plus,
  Search,
  Edit2,
  Trash2,
  Boxes,
  Sparkles,
  Gift,
  ImagePlus,
  Upload,
  Download,
  FileJson,
  CheckCircle2,
  X,
} from 'lucide-react'
import type { MenuVariant, Product, StockItem } from '../lib/data'
import { normalizeProduct, normalizeStockItem } from '../lib/data'
import { STORAGE_KEYS, readStorage, writeStorage } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'

// ─── Dynamic Currency Resolution Helper ───────────────────────────────────────

function getStoredCurrency(): string {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEYS.PROFILE) || localStorage.getItem(STORAGE_KEYS.PROFILE_LEGACY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return parsed.currency || 'PKR'
    }
  } catch (e) {
    console.error('Error resolving currency:', e)
  }
  return 'PKR'
}

// ─── Main Inventory & Menu Catalog Component ──────────────────────────────────

interface InventoryPageProps {
  stock?: StockItem[]
  setStock?: Dispatch<SetStateAction<StockItem[]>>
  menuProducts?: Product[]
  setMenuProducts?: Dispatch<SetStateAction<Product[]>>
  notify?: (msg: string) => void
  menuOnly?: boolean
}

export function InventoryPage({
  stock: propStock = [],
  setStock: setStockProp,
  menuProducts: propProducts = [],
  setMenuProducts: setMenuProductsProp,
  menuOnly = false,
}: InventoryPageProps) {
  const [activeTab, setActiveTab] = useState<'stock' | 'dishes' | 'deals' | 'extras'>(menuOnly ? 'dishes' : 'stock')
  const [items, setItems] = useState<StockItem[]>(() => {
    try {
      const stored = readStorage<unknown[] | null>(
        STORAGE_KEYS.INVENTORY,
        null,
        STORAGE_KEYS.INVENTORY_LEGACY
      )
      if (Array.isArray(stored)) return stored.map((item, idx) => normalizeStockItem(item, idx))
    } catch {
      /* fall through to prop fallback */
    }
    return propStock
  })
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const stored = readStorage<unknown[] | null>(STORAGE_KEYS.MENU, null, STORAGE_KEYS.MENU_LEGACY)
      if (Array.isArray(stored)) return stored.map((p, idx) => normalizeProduct(p, idx))
    } catch {
      /* fall through to prop fallback */
    }
    return propProducts
  })
  const [currency, setCurrency] = useState<string>(() => getStoredCurrency())
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [notification, setNotification] = useState<string | null>(null)

  // Modals state
  const [editingItem, setEditingItem] = useState<StockItem | null>(null)
  const [isItemModalOpen, setIsItemModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [productModalType, setProductModalType] = useState<'dish' | 'deal' | 'extra'>('dish')
  const [isProductModalOpen, setIsProductModalOpen] = useState(false)
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const showToast = (msg: string) => {
    setNotification(msg)
    setTimeout(() => setNotification(null), 3500)
  }

  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { saveInventory: syncSaveInventory, subscribe } = usePhoenixSync()

  // Listen for live stock updates pushed through the sync layer.
  useEffect(() => {
    const unsub = subscribe('stock:updated', (data: unknown) => setItems(data as StockItem[]))
    return unsub
  }, [subscribe])

  // ─── Dynamic Storage Hydration ──────────────────────────────────────────────

  const reloadData = useCallback(() => {
    // 1. Resolve currency from the stored business profile
    setCurrency(getStoredCurrency())

    // 2. Inventory items (canonical key first, legacy key for old installs)
    try {
      const storedInv = readStorage<unknown[] | null>(
        STORAGE_KEYS.INVENTORY,
        null,
        STORAGE_KEYS.INVENTORY_LEGACY
      )
      setItems(Array.isArray(storedInv) ? storedInv.map((item, idx) => normalizeStockItem(item, idx)) : [])
    } catch (err) {
      console.warn('Failed to parse inventory storage:', err)
    }

    // 3. Menu products
    try {
      const storedProds = readStorage<unknown[] | null>(
        STORAGE_KEYS.MENU,
        null,
        STORAGE_KEYS.MENU_LEGACY
      )
      setProducts(Array.isArray(storedProds) ? storedProds.map((p, idx) => normalizeProduct(p, idx)) : [])
    } catch (err) {
      console.warn('Failed to parse menu storage:', err)
    }
  }, [])

  // Live sync with storage events (setState happens in event handlers, not the
  // effect body, so this is render-safe). Mount data is hydrated lazily above.
  useEffect(() => {
    const handleSync = () => reloadData()
    window.addEventListener('storage', handleSync)
    window.addEventListener('phoenix:database-updated', handleSync)
    return () => {
      window.removeEventListener('storage', handleSync)
      window.removeEventListener('phoenix:database-updated', handleSync)
    }
  }, [reloadData])

  // ─── Synchronized Persistence ───────────────────────────────────────────────

  const saveInventory = (updatedItems: StockItem[]) => {
    setItems(updatedItems)
    // Persist through the sync layer (normalizes + writes + broadcasts).
    syncSaveInventory(updatedItems)
    if (setStockProp) setStockProp(updatedItems)
  }

  const saveProducts = (updatedProducts: Product[]) => {
    setProducts(updatedProducts)
    writeStorage(STORAGE_KEYS.MENU, updatedProducts, STORAGE_KEYS.MENU_LEGACY)
    if (setMenuProductsProp) setMenuProductsProp(updatedProducts)
    window.dispatchEvent(new CustomEvent('phoenix:database-updated', { detail: { key: STORAGE_KEYS.MENU } }))
  }

  // Stock Adjustment (+ / -)
  const adjustStock = (id: number | string, delta: number) => {
    const updated = items.map((it) =>
      it.id === id ? { ...it, stock: Math.max(0, it.stock + delta) } : it
    )
    saveInventory(updated)
  }

  // Recipe Cost and Profit Margin computation
  const calculateCost = (recipe?: Product['recipe']) => {
    if (!recipe || recipe.length === 0) return 0
    return recipe.reduce((acc, r) => {
      const ingredientId = r.ingredientId ?? r.stockId
      const match = items.find(
        (i) =>
          i.id === ingredientId ||
          String(i.id) === String(ingredientId) ||
          (r.stockName !== undefined && i.name.toLowerCase() === r.stockName.trim().toLowerCase()) ||
          (r.name !== undefined && i.name.toLowerCase() === r.name.trim().toLowerCase())
      )
      const unitCost = match ? match.cost : 0
      return acc + unitCost * (r.quantity || 1)
    }, 0)
  }

  // ─── Filtered Data Queries ──────────────────────────────────────────────────

  const regularDishes = useMemo(
    () =>
      products.filter(
        (p) =>
          p.itemType === 'dish' ||
          (!p.itemType &&
            !p.category?.toLowerCase().includes('deal') &&
            !p.category?.toLowerCase().includes('extra'))
      ),
    [products]
  )

  const dealProducts = useMemo(
    () => products.filter((p) => p.itemType === 'deal' || p.category?.toLowerCase().includes('deal')),
    [products]
  )

  const extraProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          p.itemType === 'extra' ||
          p.category?.toLowerCase().includes('extra') ||
          p.category?.toLowerCase().includes('sauce') ||
          p.category?.toLowerCase().includes('topping') ||
          p.category?.toLowerCase().includes('addon')
      ),
    [products]
  )

  // Metrics
  const totalStockItems = items.length
  const totalInventoryValue = items.reduce((acc, it) => acc + it.stock * it.cost, 0)
  const lowStockCount = items.filter((it) => it.par > 0 && it.stock <= it.par).length
  const totalDealsCount = dealProducts.length
  const totalExtrasCount = extraProducts.length

  // Categories
  const stockCategories = useMemo(
    () => ['All', ...Array.from(new Set(items.map((i) => i.category).filter(Boolean)))],
    [items]
  )
  const dishCategories = useMemo(
    () => ['All', ...Array.from(new Set(regularDishes.map((p) => p.category).filter(Boolean)))],
    [regularDishes]
  )

  // Filtered views
  const filteredStock = useMemo(() => {
    return items.filter((it) => {
      const matchSearch =
        it.name.toLowerCase().includes(search.toLowerCase()) ||
        String(it.id).toLowerCase().includes(search.toLowerCase()) ||
        (it.supplier && it.supplier.toLowerCase().includes(search.toLowerCase()))
      const matchCat = selectedCategory === 'All' || it.category === selectedCategory
      const matchLow = !lowStockOnly || (it.par > 0 && it.stock <= it.par)
      return matchSearch && matchCat && matchLow
    })
  }, [items, search, selectedCategory, lowStockOnly])

  const filteredDishes = useMemo(() => {
    return regularDishes.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase())
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory
      return matchSearch && matchCat
    })
  }, [regularDishes, search, selectedCategory])

  const filteredDeals = useMemo(() => {
    return dealProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.dealItems && p.dealItems.some((di) => di.toLowerCase().includes(search.toLowerCase())))
    )
  }, [dealProducts, search])

  const filteredExtras = useMemo(() => {
    return extraProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase())
    )
  }, [extraProducts, search])

  // ─── JSON File Import / Export Handlers ──────────────────────────────────────

  const handleJsonFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const raw = evt.target?.result as string
        const parsed = JSON.parse(raw)
        let importedInv = 0
        let importedMenu = 0

        if (Array.isArray(parsed)) {
          const isInventory =
            parsed.length > 0 &&
            ('stock' in parsed[0] || 'cost' in parsed[0] || 'par' in parsed[0])
          if (isInventory) {
            saveInventory(parsed.map((it: unknown, i: number) => normalizeStockItem(it, i)))
            importedInv = parsed.length
          } else {
            saveProducts(parsed.map((p: unknown, i: number) => normalizeProduct(p, i)))
            importedMenu = parsed.length
          }
        } else if (typeof parsed === 'object' && parsed !== null) {
          if (Array.isArray(parsed.inventory)) {
            saveInventory(
              parsed.inventory.map((it: unknown, i: number) => normalizeStockItem(it, i))
            )
            importedInv = parsed.inventory.length
          }
          if (Array.isArray(parsed.menu) || Array.isArray(parsed.products)) {
            const menuArray = parsed.menu || parsed.products
            saveProducts(menuArray.map((p: unknown, i: number) => normalizeProduct(p, i)))
            importedMenu = menuArray.length
          }
        }
        showToast(`Imported ${importedInv} inventory items & ${importedMenu} menu items!`)
        setIsJsonModalOpen(false)
      } catch {
        alert('Invalid JSON file format. Please upload a valid Phoenix Restro JSON file.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const exportFullJson = () => {
    const exportData = {
      exportDate: new Date().toISOString(),
      inventory: items,
      menu: products,
    }
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `phoenix_inventory_menu_${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-full flex-col bg-[#f4f7f5] text-[#172624]">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-[#173b35] px-5 py-3 text-xs font-black text-white shadow-xl animate-fade-in">
          <CheckCircle2 size={16} className="text-[#5cd698]" />
          <span>{notification}</span>
        </div>
      )}

      {/* Top Banner Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dce5e1] bg-white px-8 py-5 shadow-sm">
        <div>
          <span className="text-[9px] font-black uppercase tracking-[.18em] text-[#329062]">
            Dynamic Multi-Terminal Database
          </span>
          <h1 className="mt-0.5 text-2xl font-black tracking-tight text-[#172624]">
            Inventory &amp; Menu Catalog
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsJsonModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-[#dce5e1] bg-[#fbfdfc] px-3.5 py-2.5 text-xs font-bold text-[#32524a] transition hover:bg-[#eef3f0]"
          >
            <Upload size={14} className="text-[#329062]" /> Import JSON File
          </button>
          <button
            onClick={exportFullJson}
            className="flex items-center gap-1.5 rounded-xl border border-[#dce5e1] bg-[#fbfdfc] px-3.5 py-2.5 text-xs font-bold text-[#32524a] transition hover:bg-[#eef3f0]"
          >
            <Download size={14} className="text-[#2b72a3]" /> Export JSON
          </button>

          {activeTab === 'stock' ? (
            <button
              onClick={() => {
                setEditingItem(null)
                setIsItemModalOpen(true)
              }}
              className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
            >
              <Plus size={15} /> Add Stock Item
            </button>
          ) : activeTab === 'deals' ? (
            <button
              onClick={() => {
                setEditingProduct(null)
                setProductModalType('deal')
                setIsProductModalOpen(true)
              }}
              className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
            >
              <Plus size={15} /> Add Deal / Combo
            </button>
          ) : activeTab === 'extras' ? (
            <button
              onClick={() => {
                setEditingProduct(null)
                setProductModalType('extra')
                setIsProductModalOpen(true)
              }}
              className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
            >
              <Plus size={15} /> Add Extra / Sauce
            </button>
          ) : (
            <button
              onClick={() => {
                setEditingProduct(null)
                setProductModalType('dish')
                setIsProductModalOpen(true)
              }}
              className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
            >
              <Plus size={15} /> Add Dish
            </button>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 space-y-6 overflow-y-auto p-8">
        {/* Metric Cards */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {menuOnly ? (
            <>
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#738882]">Dishes</span>
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#eef3f0] text-[#173b35]">
                    <UtensilsCrossed size={16} />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-black text-[#172624]">{regularDishes.length}</p>
                <p className="text-[9px] text-[#788e87]">Menu dishes &amp; recipes</p>
              </div>

              <div className="rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#738882]">Menu Items</span>
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#eafaf1] text-[#329062]">
                    <Boxes size={16} />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-black text-[#172624]">
                  {regularDishes.length + totalDealsCount + totalExtrasCount}
                </p>
                <p className="text-[9px] text-[#788e87]">Total menu offerings</p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#738882]">Stock Items</span>
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#eef3f0] text-[#173b35]">
                    <Package size={16} />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-black text-[#172624]">{totalStockItems}</p>
                <p className="text-[9px] text-[#788e87]">Raw ingredients &amp; supplies</p>
              </div>

              <div className="rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#738882]">Inventory Value</span>
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#eafaf1] text-[#329062]">
                    <DollarSign size={16} />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-black text-[#172624]">
                  {currency}{' '}
                  {totalInventoryValue.toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  })}
                </p>
                <p className="text-[9px] text-[#788e87]">Stock at par unit cost</p>
              </div>
            </>
          )}

          <div className="rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#738882]">Combo Deals</span>
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#fff3ec] text-[#f36b2b]">
                <Gift size={16} />
              </span>
            </div>
            <p className="mt-2 text-2xl font-black text-[#172624]">{totalDealsCount}</p>
            <p className="text-[9px] text-[#788e87]">Configured meal packages</p>
          </div>

          <div className="rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#738882]">Extras &amp; Toppings</span>
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#f0f4f8] text-[#2b72a3]">
                <Sparkles size={16} />
              </span>
            </div>
            <p className="mt-2 text-2xl font-black text-[#172624]">{totalExtrasCount}</p>
            <p className="text-[9px] text-[#788e87]">Add-ons &amp; side items</p>
          </div>
        </div>

        {/* Tab Navigation & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#dce5e1] bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#f0f4f2] p-1">
            {!menuOnly && (
              <button
                onClick={() => {
                  setActiveTab('stock')
                  setSelectedCategory('All')
                }}
                className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                  activeTab === 'stock'
                    ? 'bg-white text-[#172624] shadow-sm'
                    : 'text-[#61766f] hover:text-[#172624]'
                }`}
              >
                Stock Ledger ({items.length})
              </button>
            )}
            <button
              onClick={() => {
                setActiveTab('dishes')
                setSelectedCategory('All')
              }}
              className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                activeTab === 'dishes'
                  ? 'bg-white text-[#172624] shadow-sm'
                  : 'text-[#61766f] hover:text-[#172624]'
              }`}
            >
              Dishes &amp; Recipes ({regularDishes.length})
            </button>
            <button
              onClick={() => {
                setActiveTab('deals')
                setSelectedCategory('All')
              }}
              className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                activeTab === 'deals'
                  ? 'bg-white text-[#172624] shadow-sm'
                  : 'text-[#61766f] hover:text-[#172624]'
              }`}
            >
              🎁 Deals &amp; Combos ({dealProducts.length})
            </button>
            <button
              onClick={() => {
                setActiveTab('extras')
                setSelectedCategory('All')
              }}
              className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                activeTab === 'extras'
                  ? 'bg-white text-[#172624] shadow-sm'
                  : 'text-[#61766f] hover:text-[#172624]'
              }`}
            >
              ✨ Extras &amp; Sauces ({extraProducts.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2">
              <Search size={15} className="text-[#8ba099]" />
              <input
                type="text"
                placeholder={
                  activeTab === 'stock'
                    ? 'Search ingredients, SKU...'
                    : activeTab === 'deals'
                    ? 'Search deals, items included...'
                    : 'Search items...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-52 bg-transparent text-xs font-semibold text-[#172624] outline-none placeholder:text-[#91a39d]"
              />
              {search && (
                <button onClick={() => setSearch('')} className="text-gray-400 hover:text-black">
                  <X size={13} />
                </button>
              )}
            </div>

            {activeTab === 'stock' && (
              <button
                onClick={() => setLowStockOnly(!lowStockOnly)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  lowStockOnly
                    ? 'border-[#f36b2b] bg-[#fff5f0] text-[#f36b2b]'
                    : 'border-[#dce5e1] bg-white text-[#526a63] hover:border-[#adc1ba]'
                }`}
              >
                <AlertTriangle size={14} />
                <span>Low stock ({lowStockCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Category Filter Chips */}
        {activeTab === 'stock' && stockCategories.length > 2 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase text-[#738882]">Category:</span>
            {stockCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  selectedCategory === cat
                    ? 'bg-[#173b35] text-white shadow-sm'
                    : 'border border-[#dce5e1] bg-white text-[#516b64] hover:bg-[#eef3f0]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'dishes' && dishCategories.length > 2 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase text-[#738882]">Category:</span>
            {dishCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  selectedCategory === cat
                    ? 'bg-[#173b35] text-white shadow-sm'
                    : 'border border-[#dce5e1] bg-white text-[#516b64] hover:bg-[#eef3f0]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* ─── TAB 1: STOCK LEDGER ─────────────────────────────────────────── */}
        {activeTab === 'stock' && (
          <div className="overflow-hidden rounded-2xl border border-[#dce5e1] bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#dce5e1] bg-[#f8faf9] text-[10px] font-black uppercase tracking-wider text-[#61766f]">
                  <tr>
                    <th className="px-5 py-3.5">Ingredient / SKU</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Current Stock</th>
                    <th className="px-4 py-3.5">Par Target</th>
                    <th className="px-4 py-3.5">Unit Cost</th>
                    <th className="px-4 py-3.5">Total Value</th>
                    <th className="px-4 py-3.5">Supplier</th>
                    <th className="px-5 py-3.5 text-right">Adjust / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2f0]">
                  {filteredStock.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center text-[#7e918b]">
                        <Boxes size={32} className="mx-auto mb-2 text-[#cbdad4]" />
                        <p className="text-sm font-bold text-[#172624]">No inventory items configured</p>
                        <p className="mt-1 text-xs text-[#718780]">
                          Click &quot;Add Stock Item&quot; or import a JSON backup file to load ingredients.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredStock.map((item) => {
                      const isLow = item.par > 0 && item.stock <= item.par
                      return (
                        <tr key={item.id} className="transition hover:bg-[#fbfcfc]">
                          <td className="px-5 py-3.5">
                            <p className="font-black text-[#172624]">{item.name}</p>
                            <p className="text-[10px] text-[#718780]">{item.id || item.id}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="rounded-lg bg-[#eef3f0] px-2 py-0.5 text-[10px] font-bold text-[#173b35]">
                              {item.category}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-black ${
                                  isLow ? 'text-[#c24621]' : 'text-[#172624]'
                                }`}
                              >
                                {item.stock.toLocaleString()} {item.unit}
                              </span>
                              {isLow && (
                                <span className="rounded bg-[#feebe7] px-1.5 py-0.5 text-[9px] font-black text-[#c24621]">
                                  LOW
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#5a716a]">
                            {item.par.toLocaleString()} {item.unit}
                          </td>
                          <td className="px-4 py-3.5 font-bold text-[#172624]">
                            {currency} {item.cost.toFixed(2)}
                          </td>
                          <td className="px-4 py-3.5 font-black text-[#173b35]">
                            {currency}{' '}
                            {(item.stock * item.cost).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="px-4 py-3.5 text-[#5a716a]">{item.supplier || '—'}</td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Subtract 1"
                                onClick={() => adjustStock(item.id, -1)}
                                className="grid h-7 w-7 place-items-center rounded-lg border border-[#dce5e1] font-bold text-[#172624] hover:bg-[#f0f4f2]"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                title="Add 1"
                                onClick={() => adjustStock(item.id, 1)}
                                className="grid h-7 w-7 place-items-center rounded-lg border border-[#dce5e1] font-bold text-[#172624] hover:bg-[#f0f4f2]"
                              >
                                +
                              </button>
                              <button
                                type="button"
                                title="Edit Item"
                                onClick={() => {
                                  setEditingItem(item)
                                  setIsItemModalOpen(true)
                                }}
                                className="grid h-7 w-7 place-items-center rounded-lg text-[#5a716a] hover:bg-[#eef3f0]"
                              >
                                <Edit2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB 2: DISHES & RECIPES ─────────────────────────────────────── */}
        {activeTab === 'dishes' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDishes.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-[#cbdad4] p-12 text-center text-[#7e918b]">
                <UtensilsCrossed size={36} className="mx-auto mb-2 text-[#cbdad4]" />
                <p className="text-sm font-bold text-[#172624]">No dishes configured</p>
                <p className="mt-1 text-xs text-[#718780]">Import a menu JSON or click &quot;Add Dish&quot;.</p>
              </div>
            ) : (
              filteredDishes.map((prod) => {
                const recipeCount = prod.recipe?.length || 0
                const foodCost = calculateCost(prod.recipe)
                const margin = prod.basePrice > 0 ? ((prod.basePrice - foodCost) / prod.basePrice) * 100 : 0
                return (
                  <div
                    key={prod.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#dce5e1] bg-white p-5 shadow-sm transition hover:border-[#adc1ba]"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          {prod.image && (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="mb-2 h-20 w-full rounded-xl border border-[#e8f0ec] object-cover"
                            />
                          )}
                          <span className="rounded-lg bg-[#eef3f0] px-2 py-0.5 text-[9px] font-bold text-[#173b35]">
                            {prod.category}
                          </span>
                          <h3 className="mt-1 text-sm font-black text-[#172624]">{prod.name}</h3>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-black text-[#173b35]">
                            {currency} {prod.basePrice?.toLocaleString()}
                          </span>
                          {foodCost > 0 && !menuOnly && (
                            <p className="text-[10px] font-bold text-[#329062]">
                              Margin: {margin.toFixed(0)}%
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Variants if any */}
                      {prod.variants && prod.variants.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#edf2f0] pt-2">
                          {prod.variants.map((v, i) => (
                            <span
                              key={i}
                              className="rounded-md border border-[#dce5e1] bg-[#f9fbfa] px-2 py-0.5 text-[10px] font-bold text-[#455c56]"
                            >
                              {v.name}: {currency} {v.price}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Recipe ingredients */}
                      <div className="mt-3 border-t border-[#edf2f0] pt-3">
                        <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#61766f]">
                          <span>Recipe Deduction ({recipeCount})</span>
                          {foodCost > 0 && !menuOnly && (
                            <span className="text-[#f36b2b]">
                              Cost: {currency} {foodCost.toFixed(2)}
                            </span>
                          )}
                        </div>
                        {recipeCount === 0 ? (
                          <p className="mt-1 text-[11px] italic text-[#8ea29c]">No ingredients mapped</p>
                        ) : (
                          <div className="mt-2 space-y-1 text-xs">
                            {prod.recipe!.slice(0, 4).map((r, idx) => {
                              const matched = items.find((i) => i.id === r.ingredientId)
                              return (
                                <div key={idx} className="flex justify-between text-[#415852]">
                                  <span className="truncate pr-2">{matched?.name || r.ingredientId}</span>
                                  <span className="font-bold">
                                    {r.quantity} {r.unit}
                                  </span>
                                </div>
                              )
                            })}
                            {recipeCount > 4 && (
                              <p className="text-[10px] font-bold text-[#f36b2b]">
                                +{recipeCount - 4} more ingredients...
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#edf2f0] pt-3">
                      <span className="text-[10px] font-bold text-[#718780]">
                        Station:{' '}
                        <b className="text-[#172624]">
                          {(prod.preparationStation || 'kitchen').toUpperCase()}
                        </b>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(prod)
                            setProductModalType('dish')
                            setIsProductModalOpen(true)
                          }}
                          className="flex items-center gap-1 text-xs font-black text-[#f36b2b] hover:underline"
                        >
                          <Edit2 size={12} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Remove "${prod.name}" from catalog?`)) {
                              saveProducts(products.filter((p) => p.id !== prod.id))
                            }
                          }}
                          className="text-gray-400 hover:text-red-500"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

        {/* ─── TAB 3: DEALS & COMBOS ───────────────────────────────────────── */}
        {activeTab === 'deals' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDeals.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-[#cbdad4] p-12 text-center text-[#7e918b]">
                <Gift size={36} className="mx-auto mb-2 text-[#cbdad4]" />
                <p className="text-sm font-bold text-[#172624]">No combo deals configured</p>
                <p className="mt-1 text-xs text-[#718780]">
                  Click &quot;Add Deal / Combo&quot; to configure meal deals and bundles.
                </p>
              </div>
            ) : (
              filteredDeals.map((deal) => {
                const foodCost = calculateCost(deal.recipe)
                const margin = deal.basePrice > 0 ? ((deal.basePrice - foodCost) / deal.basePrice) * 100 : 0
                const comboCount = deal.dealItems?.length || 0
                return (
                  <div
                    key={deal.id}
                    className="flex flex-col justify-between rounded-2xl border-2 border-[#fcdcd0] bg-white p-5 shadow-sm transition hover:border-[#f36b2b]"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          {deal.image && (
                            <img
                              src={deal.image}
                              alt={deal.name}
                              className="mb-2 h-20 w-full rounded-xl border border-[#fcdcd0] object-cover"
                            />
                          )}
                          <span className="rounded-lg bg-[#fff1eb] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#f36b2b]">
                            COMBO DEAL
                          </span>
                          <h3 className="mt-1 text-base font-black text-[#172624]">{deal.name}</h3>
                        </div>
                        <div className="text-right">
                          <span className="text-sm font-black text-[#f36b2b]">
                            {currency} {deal.basePrice?.toLocaleString()}
                          </span>
                          {foodCost > 0 && !menuOnly && (
                            <p className="text-[10px] font-bold text-[#329062]">
                              Margin: {margin.toFixed(0)}%
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Bundle Items List */}
                      <div className="mt-3 rounded-xl border border-[#e8f0ec] bg-[#fafcfb] p-3">
                        <p className="text-[10px] font-black uppercase text-[#61766f]">
                          Included in Deal ({comboCount}):
                        </p>
                        {comboCount === 0 ? (
                          <p className="mt-1 text-[11px] italic text-[#8ea29c]">No items listed</p>
                        ) : (
                          <ul className="mt-2 space-y-1 text-xs">
                            {deal.dealItems!.map((itemText, idx) => (
                              <li key={idx} className="flex items-center gap-1.5 font-bold text-[#233f39]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#f36b2b]" />
                                <span>{itemText}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Recipe stock deduction for the deal */}
                      <div className="mt-3 border-t border-[#edf2f0] pt-2">
                        <div className="flex items-center justify-between text-[10px] font-bold text-[#61766f]">
                          <span>Stock Recipe Linked:</span>
                          <span className="font-black text-[#172624]">
                            {deal.recipe?.length || 0} ingredients
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#edf2f0] pt-3">
                      <span className="text-[10px] font-bold text-[#718780]">
                        Station: <b>{(deal.preparationStation || 'kitchen').toUpperCase()}</b>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(deal)
                            setProductModalType('deal')
                            setIsProductModalOpen(true)
                          }}
                          className="flex items-center gap-1 text-xs font-black text-[#f36b2b] hover:underline"
                        >
                          <Edit2 size={12} /> Edit Deal
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete deal "${deal.name}"?`)) {
                              saveProducts(products.filter((p) => p.id !== deal.id))
                            }
                          }}
                          className="text-gray-400 hover:text-red-500"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

        {/* ─── TAB 4: EXTRAS & ADD-ONS ─────────────────────────────────────── */}
        {activeTab === 'extras' && (
          <div className="overflow-hidden rounded-2xl border border-[#dce5e1] bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#dce5e1] bg-[#f8faf9] text-[10px] font-black uppercase tracking-wider text-[#61766f]">
                  <tr>
                    <th className="px-5 py-3.5">Extra / Add-on Item</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Selling Price</th>
                    {!menuOnly && <th className="px-4 py-3.5">Mapped Stock Deduction</th>}
                    {!menuOnly && <th className="px-4 py-3.5">Est. Cost</th>}
                    {!menuOnly && <th className="px-4 py-3.5">Margin</th>}
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2f0]">
                  {filteredExtras.length === 0 ? (
                    <tr>
                      <td colSpan={menuOnly ? 4 : 7} className="py-16 text-center text-[#7e918b]">
                        <Sparkles size={32} className="mx-auto mb-2 text-[#cbdad4]" />
                        <p className="text-sm font-bold text-[#172624]">No extra items or sauces configured</p>
                        <p className="mt-1 text-xs text-[#718780]">
                          Click &quot;Add Extra / Sauce&quot; to add cheese slices, dips, sauces, or toppings.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredExtras.map((extra) => {
                      const foodCost = calculateCost(extra.recipe)
                      const margin = extra.basePrice > 0 ? ((extra.basePrice - foodCost) / extra.basePrice) * 100 : 0
                      const firstIng = extra.recipe?.[0]
                      const matchedIng = firstIng ? items.find((i) => i.id === firstIng.ingredientId) : null
                      return (
                        <tr key={extra.id} className="transition hover:bg-[#fbfcfc]">
                          <td className="px-5 py-3.5">
                            <p className="font-black text-[#172624]">{extra.name}</p>
                            <p className="text-[10px] text-[#718780]">{extra.id}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="rounded-lg bg-[#eef3f0] px-2 py-0.5 text-[10px] font-bold text-[#173b35]">
                              {extra.category || 'Extras'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-black text-[#173b35]">
                            {currency} {extra.basePrice?.toLocaleString()}
                          </td>
                          {!menuOnly && (
                            <td className="px-4 py-3.5">
                              {matchedIng ? (
                                <span className="font-bold text-[#3d5952]">
                                  {firstIng?.quantity} {firstIng?.unit} of {matchedIng.name}
                                </span>
                              ) : (
                                <span className="italic text-[#8ea29c]">No stock linked</span>
                              )}
                            </td>
                          )}
                          {!menuOnly && (
                            <td className="px-4 py-3.5 font-bold text-[#172624]">
                              {currency} {foodCost.toFixed(2)}
                            </td>
                          )}
                          {!menuOnly && (
                            <td className="px-4 py-3.5 font-black text-[#329062]">
                              {margin.toFixed(0)}%
                            </td>
                          )}
                          <td className="px-5 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProduct(extra)
                                  setProductModalType('extra')
                                  setIsProductModalOpen(true)
                                }}
                                className="flex items-center gap-1 text-xs font-black text-[#f36b2b] hover:underline"
                              >
                                <Edit2 size={12} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`Delete "${extra.name}"?`)) {
                                    saveProducts(products.filter((p) => p.id !== extra.id))
                                  }
                                }}
                                className="text-gray-400 hover:text-red-500"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ─── JSON File Import Modal ────────────────────────────────────────── */}
      {isJsonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-[24px] border border-[#dce5e1] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf2f0] pb-3">
              <div className="flex items-center gap-2">
                <FileJson className="text-[#f36b2b]" size={20} />
                <h3 className="font-black text-[#172624]">Import JSON File</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsJsonModalOpen(false)}
                className="text-gray-400 hover:text-black"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-3 text-xs text-[#526a63]">
              Select a JSON file containing menu items, ingredients, deals, or extras. Existing unreferenced data will remain intact.
            </p>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#cbdad4] bg-[#fafcfb] p-8 text-center transition hover:border-[#f36b2b]"
            >
              <Upload size={32} className="mb-2 text-[#8ea29c]" />
              <p className="text-xs font-black text-[#172624]">Click to browse JSON file</p>
              <p className="mt-1 text-[10px] text-[#718780]">Supports full backup or catalog JSON</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleJsonFileUpload}
                className="hidden"
              />
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setIsJsonModalOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-[#61766f] hover:bg-[#edf2f0]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Ingredient Edit / Add Modal ───────────────────────────────────── */}
      {isItemModalOpen && (
        <IngredientModal
          item={editingItem}
          currency={currency}
          onClose={() => setIsItemModalOpen(false)}
          onSave={(saved) => {
            if (editingItem) {
              saveInventory(items.map((it) => (it.id === saved.id ? saved : it)))
              showToast(`Updated ingredient: ${saved.name}`)
            } else {
              saveInventory([...items, saved])
              showToast(`Added ingredient: ${saved.name}`)
            }
            setIsItemModalOpen(false)
          }}
          onDelete={(id) => {
            saveInventory(items.filter((it) => it.id !== id))
            showToast('Ingredient deleted.')
            setIsItemModalOpen(false)
          }}
        />
      )}

      {/* ─── Product / Deal / Extra Modal ──────────────────────────────────── */}
      {isProductModalOpen && (
        <ProductOrDealModal
          product={editingProduct}
          itemType={productModalType}
          currency={currency}
          inventory={items}
          onClose={() => setIsProductModalOpen(false)}
          onSave={(saved) => {
            if (editingProduct) {
              saveProducts(products.map((p) => (p.id === saved.id ? saved : p)))
              showToast(`Updated: ${saved.name}`)
            } else {
              saveProducts([...products, saved])
              showToast(`Created: ${saved.name}`)
            }
            setIsProductModalOpen(false)
          }}
        />
      )}
    </div>
  )
}

// ─── Ingredient Modal ─────────────────────────────────────────────────────────

function IngredientModal({
  item,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  item: StockItem | null
  currency: string
  onSave: (item: StockItem) => void
  onDelete: (id: number | string) => void
  onClose: () => void
}) {
  const [formData, setFormData] = useState<StockItem>(() => {
    return (
      item || {
        id: `INV-${Date.now()}`,
        name: '',
        category: '',
        stock: 0,
        par: 0,
        cost: 0,
        unit: 'pcs',
        supplier: '',
        supplierContact: '',
      }
    )
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg rounded-[24px] border border-[#dce5e1] bg-white p-6 shadow-2xl">
        <h2 className="text-base font-black text-[#172624]">
          {item ? 'Edit Stock Ingredient' : 'Add New Stock Ingredient'}
        </h2>
        <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-[#536c65]">Ingredient Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
              placeholder="e.g. Cheese, Flour, Patty, Oil"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Category</label>
            <input
              type="text"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
              placeholder="Dairy, Meat, Bakery, Packaging"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Unit (kg, g, L, ml, pcs, box)</label>
            <input
              type="text"
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
              placeholder="pcs / kg / L"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Current Stock Level</label>
            <input
              type="number"
              step="any"
              value={formData.stock}
              onChange={(e) => setFormData({ ...formData, stock: parseFloat(e.target.value) || 0 })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Par Alert Level (Min)</label>
            <input
              type="number"
              step="any"
              value={formData.par}
              onChange={(e) => setFormData({ ...formData, par: parseFloat(e.target.value) || 0 })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Cost Per Unit ({currency})</label>
            <input
              type="number"
              step="any"
              value={formData.cost}
              onChange={(e) => setFormData({ ...formData, cost: parseFloat(e.target.value) || 0 })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Supplier Name</label>
            <input
              type="text"
              value={formData.supplier || ''}
              onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
              placeholder="Supplier or Market"
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Supplier Phone / Contact</label>
            <input
              type="text"
              value={formData.supplierContact || ''}
              onChange={(e) => setFormData({ ...formData, supplierContact: e.target.value })}
              placeholder="0300-1234567"
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-[#edf1ef] pt-4">
          {item ? (
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              className="flex items-center gap-1 text-xs font-bold text-[#c24621] hover:underline"
            >
              <Trash2 size={13} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-bold text-[#61766f] hover:bg-[#edf2f0]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onSave(formData)}
              className="rounded-xl bg-[#f36b2b] px-5 py-2 text-xs font-black text-white shadow-md hover:bg-[#de5c1f]"
            >
              Save Ingredient
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Product / Deal / Extra Modal ─────────────────────────────────────────────

function ProductOrDealModal({
  product,
  itemType,
  currency,
  inventory,
  onSave,
  onClose,
}: {
  product: Product | null
  itemType: 'dish' | 'deal' | 'extra'
  currency: string
  inventory: StockItem[]
  onSave: (product: Product) => void
  onClose: () => void
}) {
  const [formData, setFormData] = useState<Product>(() => {
    return (
      product || {
        id: `PROD-${Date.now()}`,
        name: '',
        category: itemType === 'deal' ? 'Deals' : itemType === 'extra' ? 'Extras' : '',
        price: 0,
        basePrice: 0,
        itemType: itemType,
        dealItems: [],
        recipe: [],
        variants: [],
        preparationStation: 'kitchen',
        inStock: true,
      }
    )
  })

  const [dealItemInput, setDealItemInput] = useState('')
  const [selectedIngredientId, setSelectedIngredientId] = useState(inventory[0]?.id || '')
  const [ingredientQty, setIngredientQty] = useState(1)

  // Variant Inputs
  const [variantName, setVariantName] = useState('')
  const [variantPrice, setVariantPrice] = useState<number>(0)
  const [variantMultiplier, setVariantMultiplier] = useState<number>(1)

  // Menu item image (dishes & deals only)
  const productImageInputRef = useRef<HTMLInputElement>(null)
  const readProductImage = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return
    if (file.size > 2_000_000) return
    const reader = new FileReader()
    reader.onload = () => {
      setFormData({ ...formData, image: String(reader.result) })
    }
    reader.readAsDataURL(file)
  }

  const addDealComponent = () => {
    if (!dealItemInput.trim()) return
    setFormData({
      ...formData,
      dealItems: [...(formData.dealItems || []), dealItemInput.trim()],
    })
    setDealItemInput('')
  }

  const removeDealComponent = (index: number) => {
    setFormData({
      ...formData,
      dealItems: formData.dealItems?.filter((_, i) => i !== index),
    })
  }

  const addRecipeIngredient = () => {
    if (!selectedIngredientId) return
    const matched = inventory.find((i) => i.id === selectedIngredientId)
    const exists = formData.recipe?.some((r) => r.ingredientId === selectedIngredientId)
    if (exists) return
    setFormData({
      ...formData,
      recipe: [
        ...(formData.recipe || []),
        {
          ingredientId: selectedIngredientId,
          quantity: ingredientQty,
          unit: matched?.unit || 'pcs',
        },
      ],
    })
  }

  const removeRecipeIngredient = (id: number | string | undefined) => {
    setFormData({
      ...formData,
      recipe: formData.recipe?.filter((r) => r.ingredientId !== id),
    })
  }

  const addVariant = () => {
    if (!variantName.trim()) return
    const newVariant: MenuVariant = {
      id: Date.now(),
      name: variantName.trim(),
      price: variantPrice || formData.basePrice || 0,
      recipeMultiplier: variantMultiplier || 1,
    }
    setFormData({
      ...formData,
      variants: [...(formData.variants || []), newVariant],
    })
    setVariantName('')
    setVariantPrice(0)
    setVariantMultiplier(1)
  }

  const removeVariant = (id: string | number) => {
    setFormData({
      ...formData,
      variants: formData.variants?.filter((v) => v.id !== id),
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[24px] border border-[#dce5e1] bg-white p-6 shadow-2xl">
        <h2 className="text-base font-black text-[#172624]">
          {product
            ? `Edit ${itemType === 'deal' ? 'Deal' : itemType === 'extra' ? 'Extra' : 'Product'}`
            : `Add New ${itemType === 'deal' ? 'Deal / Combo' : itemType === 'extra' ? 'Extra / Sauce' : 'Product'}`}
        </h2>

        <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-[#536c65]">Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
              placeholder="e.g. Item Name"
              required
            />
          </div>

          {itemType !== 'extra' && (
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-[#536c65]">Item Image</label>
              <div className="flex items-center gap-3 rounded-xl border border-[#cbdad4] bg-[#fcfdfd] p-3">
                <button
                  type="button"
                  onClick={() => productImageInputRef.current?.click()}
                  className="group grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-[#d5e0db] bg-white text-[#8b9c97] transition hover:border-[#f18f62]"
                >
                  {formData.image ? (
                    <img
                      src={formData.image}
                      alt={formData.name || 'preview'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus size={22} className="text-[#ec6428]" />
                  )}
                </button>
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-[#536c65]">
                    PNG, JPG, WEBP. Max 2 MB. Shows in POS menu & invoice.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => productImageInputRef.current?.click()}
                      className="rounded-lg bg-[#173b35] px-3 py-1.5 text-[10px] font-bold text-white"
                    >
                      <Upload size={11} className="mr-1 inline" />
                      Upload
                    </button>
                    {formData.image && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, image: '' })}
                        className="rounded-lg border border-[#dce5e1] px-3 py-1.5 text-[10px] font-bold"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <input
                  ref={productImageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    readProductImage(f)
                    if (productImageInputRef.current) productImageInputRef.current.value = ''
                  }}
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Category</label>
            <input
              type="text"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
              placeholder="e.g. Pizza, Burgers, Drinks"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold text-[#536c65]">Base Price ({currency})</label>
            <input
              type="number"
              value={formData.basePrice}
              onChange={(e) => setFormData({ ...formData, basePrice: parseFloat(e.target.value) || 0 })}
              className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3 py-2 font-bold outline-none"
            />
          </div>

          {/* Variants Configuration Section (Sizes: S, M, L, XL) */}
          {itemType === 'dish' && (
            <div className="sm:col-span-2 rounded-xl border border-[#dce5e1] bg-[#fafcfb] p-3">
              <label className="block text-[11px] font-black uppercase text-[#173b35]">
                Sizes &amp; Variants (Optional)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={variantName}
                  onChange={(e) => setVariantName(e.target.value)}
                  placeholder="Variant (e.g. Small / Large)"
                  className="flex-1 min-w-[120px] rounded-lg border border-[#cbdad4] bg-white px-3 py-1.5 font-bold outline-none"
                />
                <input
                  type="number"
                  value={variantPrice || ''}
                  onChange={(e) => setVariantPrice(parseFloat(e.target.value) || 0)}
                  placeholder={`Price (${currency})`}
                  className="w-24 rounded-lg border border-[#cbdad4] bg-white px-2 py-1.5 font-bold outline-none"
                />
                <input
                  type="number"
                  step="0.1"
                  value={variantMultiplier || ''}
                  onChange={(e) => setVariantMultiplier(parseFloat(e.target.value) || 1)}
                  placeholder="Ratio ×"
                  title="Recipe multiplier (e.g. 1.5 for Large)"
                  className="w-20 rounded-lg border border-[#cbdad4] bg-white px-2 py-1.5 font-bold outline-none"
                />
                <button
                  type="button"
                  onClick={addVariant}
                  className="rounded-lg bg-[#173b35] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#122e29]"
                >
                  + Add Size
                </button>
              </div>

              {formData.variants && formData.variants.length > 0 && (
                <div className="mt-2 space-y-1">
                  {formData.variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-lg border border-[#e4ede9] bg-white px-2.5 py-1.5"
                    >
                      <span className="font-bold text-[#233f39]">
                        {v.name} — {currency} {v.price} (Recipe × {v.recipeMultiplier || 1})
                      </span>
                      <button
                        type="button"
                        onClick={() => removeVariant(v.id)}
                        className="text-gray-400 hover:text-red-500"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Deal Items Builder */}
          {itemType === 'deal' && (
            <div className="sm:col-span-2 rounded-xl border border-[#dce5e1] bg-[#fafcfb] p-3">
              <label className="block text-[11px] font-black uppercase text-[#173b35]">
                Combo Bundle Components
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={dealItemInput}
                  onChange={(e) => setDealItemInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addDealComponent())}
                  placeholder="e.g. 1 Medium Pizza, 2 Drinks"
                  className="flex-1 rounded-lg border border-[#cbdad4] bg-white px-3 py-1.5 font-bold outline-none"
                />
                <button
                  type="button"
                  onClick={addDealComponent}
                  className="rounded-lg bg-[#173b35] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#122e29]"
                >
                  Add
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {formData.dealItems?.map((it, idx) => (
                  <span
                    key={idx}
                    className="flex items-center gap-1 rounded-md bg-[#eef3f0] px-2 py-1 text-[11px] font-bold text-[#173b35]"
                  >
                    {it}
                    <button
                      type="button"
                      onClick={() => removeDealComponent(idx)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Kitchen Recipe Link */}
          <div className="sm:col-span-2 rounded-xl border border-[#dce5e1] bg-[#fafcfb] p-3">
            <label className="block text-[11px] font-black uppercase text-[#173b35]">
              Stock Deduction Recipe Mapping
            </label>
            <div className="mt-2 flex gap-2">
              <select
                value={selectedIngredientId}
                onChange={(e) => setSelectedIngredientId(e.target.value)}
                className="flex-1 rounded-lg border border-[#cbdad4] bg-white px-2 py-1.5 font-bold outline-none"
              >
                {inventory.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.name} ({inv.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="any"
                value={ingredientQty}
                onChange={(e) => setIngredientQty(parseFloat(e.target.value) || 0)}
                className="w-20 rounded-lg border border-[#cbdad4] bg-white px-2 py-1.5 font-bold outline-none"
                placeholder="Qty"
              />
              <button
                type="button"
                onClick={addRecipeIngredient}
                className="rounded-lg bg-[#329062] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#28734e]"
              >
                Link
              </button>
            </div>
            <div className="mt-2 space-y-1">
              {formData.recipe?.map((r) => {
                const matched = inventory.find((i) => i.id === r.ingredientId)
                return (
                  <div
                    key={r.ingredientId}
                    className="flex items-center justify-between rounded-lg border border-[#e4ede9] bg-white px-2.5 py-1.5"
                  >
                    <span className="font-bold text-[#233f39]">
                      {matched?.name || r.ingredientId} - {r.quantity} {r.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeRecipeIngredient(r.ingredientId ?? r.stockId)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-[#edf1ef] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-bold text-[#61766f] hover:bg-[#edf2f0]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(formData)}
            className="rounded-xl bg-[#f36b2b] px-5 py-2 text-xs font-black text-white shadow-md hover:bg-[#de5c1f]"
          >
            Save Item
          </button>
        </div>
      </div>
    </div>
  )
}

export default InventoryPage