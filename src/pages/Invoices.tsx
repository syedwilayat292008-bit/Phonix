import React, { useMemo, useState, useEffect } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  DollarSign,
  Eye,
  FileSpreadsheet,
  FileText,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Tag,
  X,
} from 'lucide-react'
import { Field, StatCard } from '../components/UI'
import type { KitchenOrder, OrderItem, RecipeIngredient } from '../lib/data'
import { money } from '../lib/data'
import { STORAGE_KEYS, readStorage, writeStorage } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'
import {
  printThermalReceipt,
  printA4Invoice,
  PrintBusinessProfile,
  ThermalPaperSize,
} from '../utils/print'

interface InvoicesPageProps {
  orders: KitchenOrder[]
  setOrders?: React.Dispatch<React.SetStateAction<KitchenOrder[]>>
  staffName: string
  notify: (message: string) => void
}

type DateFilter = 'Today' | 'Yesterday' | 'Last 7 Days' | 'This Month' | 'All Time'
type StatusFilter = 'All' | 'Paid' | 'Pending' | 'Refunded'
type TenderFilter = 'All' | 'Cash' | 'Card' | 'Online' | 'Split'
type ServiceFilter = 'All' | 'Dine-In' | 'Takeaway' | 'Delivery'

export function InvoicesPage({
  orders = [],
  setOrders,
  staffName = 'Cashier',
  notify,
}: InvoicesPageProps) {
  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFilter, setDateFilter] = useState<DateFilter>('Today')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [tenderFilter, setTenderFilter] = useState<TenderFilter>('All')
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('All')

  // Dynamic Business Profile (No Hardcoded Fallbacks)
  const [businessProfile, setBusinessProfile] = useState<PrintBusinessProfile>(() => {
    try {
      const stored =
        localStorage.getItem('phoenix_profile') ||
        localStorage.getItem('phoenix_business_profile')
      if (stored) {
        const p = JSON.parse(stored)
        return {
          name: p.name || p.restaurantName || '',
          tagline: p.tagline || p.branch || '',
          address: p.address || '',
          phone: p.phone || p.contact || '',
          taxNumber: p.taxNumber || p.ntn || p.strn || p.gstin || '',
          fbrPosId: p.fbrPosId || '',
          currency: p.currency || 'Rs.',
          receiptFooterMessage: p.receiptFooterMessage || '',
          logoUrl: p.logo || p.logoUrl || '',
        }
      }
    } catch (e) {
      console.error('Error loading business profile:', e)
    }
    return {
      name: '',
      tagline: '',
      address: '',
      phone: '',
      taxNumber: '',
      fbrPosId: '',
      currency: 'Rs.',
      receiptFooterMessage: '',
      logoUrl: '',
    }
  })

  // Modal & Preview State
  const [selectedInvoice, setSelectedInvoice] = useState<KitchenOrder | null>(null)
  const [showRefundModal, setShowRefundModal] = useState<KitchenOrder | null>(null)
  const [refundReason, setRefundReason] = useState('')
  const [isPrinting, setIsPrinting] = useState(false)

  // ── Load Dynamic Business Profile ──────────────────────────────────────────

  const loadProfile = () => {
    try {
      const stored =
        localStorage.getItem('phoenix_profile') ||
        localStorage.getItem('phoenix_business_profile')
      if (stored) {
        const p = JSON.parse(stored)
        setBusinessProfile({
          name: p.name || p.restaurantName || 'Phoenix Restro POS',
          tagline: p.tagline || p.branch || '',
          address: p.address || '',
          phone: p.phone || p.contact || '',
          taxNumber: p.taxNumber || p.ntn || p.strn || p.gstin || '',
          fbrPosId: p.fbrPosId || '',
          currency: p.currency || 'Rs.',
          receiptFooterMessage: p.receiptFooterMessage || 'Thank you for dining with us!',
          logoUrl: p.logo || p.logoUrl || '',
        })
      }
    } catch (e) {
      console.error('Error loading business profile:', e)
    }
  }

  useEffect(() => {
    const handleSync = () => loadProfile()
    window.addEventListener('storage', handleSync)
    window.addEventListener('phoenix:database-updated', handleSync)
    return () => {
      window.removeEventListener('storage', handleSync)
      window.removeEventListener('phoenix:database-updated', handleSync)
    }
  }, [])

  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getInvoices, subscribe } = usePhoenixSync()

  // Refresh paid orders into the list when a payment settles (sync/LAN).
  useEffect(() => {
    const refresh = () => {
      getInvoices().then((inv) => {
        if (setOrders) {
          setOrders((current) => {
            const map = new Map(current.map((o) => [o.id, o]))
            inv.forEach((o) => map.set(o.id, o))
            return Array.from(map.values())
          })
        }
      })
    }
    const unsub = subscribe('payment:settled', refresh)
    return unsub
  }, [subscribe, getInvoices, setOrders])

  // ── Date & Multi-Criteria Filtering Logic ───────────────────────────────────

  const filteredOrders = useMemo(() => {
    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const yesterdayStart = todayStart - 86400000
    const sevenDaysAgo = todayStart - 6 * 86400000
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()

    return (orders || []).filter((order) => {
      const orderTime = order.paidTimestamp || new Date(order.timestamp ?? order.createdAt).getTime()

      // Date Range Match
      let matchesDate = true
      if (dateFilter === 'Today') {
        matchesDate = orderTime >= todayStart
      } else if (dateFilter === 'Yesterday') {
        matchesDate = orderTime >= yesterdayStart && orderTime < todayStart
      } else if (dateFilter === 'Last 7 Days') {
        matchesDate = orderTime >= sevenDaysAgo
      } else if (dateFilter === 'This Month') {
        matchesDate = orderTime >= monthStart
      }

      // Status Match
      let matchesStatus = true
      if (statusFilter === 'Paid') {
        matchesStatus = order.paymentStatus === 'Paid'
      } else if (statusFilter === 'Pending') {
        matchesStatus = order.paymentStatus !== 'Paid' && order.paymentStatus !== 'Refunded'
      } else if (statusFilter === 'Refunded') {
        matchesStatus = order.paymentStatus === 'Refunded'
      }

      // Tender Match
      let matchesTender = true
      if (tenderFilter !== 'All') {
        matchesTender =
          (order.paymentMethod || '').toLowerCase() === tenderFilter.toLowerCase()
      }

      // Service Type Match
      let matchesService = true
      if (serviceFilter !== 'All') {
        matchesService = (order.serviceType || 'Dine-In') === serviceFilter
      }

      // Search Query Match
      const query = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !query ||
        String(order.id).toLowerCase().includes(query) ||
        (order.table || '').toLowerCase().includes(query) ||
        (order.customerName && order.customerName.toLowerCase().includes(query)) ||
        (order.customerPhone && order.customerPhone.includes(query)) ||
        (order.server && order.server.toLowerCase().includes(query)) ||
        order.items?.some((item) => item.name.toLowerCase().includes(query))

      return matchesDate && matchesStatus && matchesTender && matchesService && matchesSearch
    })
  }, [orders, dateFilter, statusFilter, tenderFilter, serviceFilter, searchQuery])

  // ── Summary Metrics ─────────────────────────────────────────────────────────

  const metrics = useMemo(() => {
    const paidInvoices = filteredOrders.filter((o) => o.paymentStatus === 'Paid')
    const totalRevenue = paidInvoices.reduce((sum, o) => sum + (Number(o.total) || 0), 0)
    const totalTax = paidInvoices.reduce((sum, o) => sum + (Number(o.tax) || 0), 0)
    const totalDiscount = paidInvoices.reduce((sum, o) => sum + (Number(o.discount) || 0), 0)
    const avgTicket = paidInvoices.length > 0 ? totalRevenue / paidInvoices.length : 0
    const refundedCount = filteredOrders.filter((o) => o.paymentStatus === 'Refunded').length

    return {
      totalRevenue,
      paidCount: paidInvoices.length,
      refundedCount,
      avgTicket,
      totalTax,
      totalDiscount,
    }
  }, [filteredOrders])

  // ── Print Engine Triggers (Universal print.ts) ──────────────────────────────

  const handlePrintThermal = async (order: KitchenOrder, size: ThermalPaperSize = '80mm') => {
    setIsPrinting(true)
    try {
      const isPaid = order.paymentStatus === 'Paid'
      const rawItems = order.items || []

      await printThermalReceipt({
        paperSize: size,
        business: businessProfile,
        invoiceNumber: String(order.id),
        orderNumber: String(order.id),
        orderType:
          order.serviceType ||
          (order.table?.toLowerCase().includes('pickup') ? 'Takeaway' : 'Dine-In'),
        tableNumber: order.table,
        cashierName: order.server || staffName,
        dateTime: order.paidTimestamp ? new Date(order.paidTimestamp) : new Date(order.timestamp ?? order.createdAt),
        customer: {
          name: order.customerName,
          phone: order.customerPhone,
          address: order.customerAddress,
        },
        items: rawItems.map((it) => {
          const qty = Number(it.qty || 1)
          const price = Number(it.unitPrice || 0)
          return {
            id: String(it.productId ?? it.name),
            name: it.name,
            variant: it.variantName,
            quantity: qty,
            unitPrice: price,
            totalPrice: price * qty,
            kitchenNotes: it.note,
            selectedFlavors: it.selectedFlavors,
            extras: it.extras,
          }
        }),
        subtotal: Number(
          order.subtotal || rawItems.reduce((s, i) => s + (i.unitPrice || 0) * (i.qty || 1), 0)
        ),
        discountAmount: Number(order.discount || 0),
        taxAmount: Number(order.tax || 0),
        total: Number(order.total || 0),
        paidAmount: Number(order.paidAmount || order.total || 0),
        paymentMethod: order.paymentMethod || 'cash',
        reprint: isPaid,
      })
      notify(`Printed ${size} receipt for Invoice #${order.id}`)
    } catch (err) {
      console.error('Thermal Print Error:', err)
      notify('Failed to trigger thermal printer')
    } finally {
      setIsPrinting(false)
    }
  }

  const handlePrintA4 = async (order: KitchenOrder) => {
    setIsPrinting(true)
    try {
      const rawItems = order.items || []

    // Build a product-image lookup from the stored menu so invoice lines can
    // show a thumbnail next to each item name.
    const menuRaw = readStorage<unknown[] | null>(STORAGE_KEYS.MENU, null, STORAGE_KEYS.MENU_LEGACY)
    const imageMap = new Map<string, string>()
    if (Array.isArray(menuRaw)) {
      menuRaw.forEach((m) => {
        const rec = (m || {}) as Record<string, unknown>
        const id = String(rec.id ?? '')
        const name = String(rec.name ?? '')
        const img = typeof rec.image === 'string' ? rec.image : ''
        if (img) {
          if (id) imageMap.set('id:' + id, img)
          if (name) imageMap.set('name:' + name, img)
        }
      })
    }

      await printA4Invoice({
        business: businessProfile,
        invoiceNumber: String(order.id),
        orderNumber: String(order.id),
        orderType: order.serviceType || 'Dine-In',
        tableNumber: order.table,
        cashierName: order.server || staffName,
        dateTime: order.paidTimestamp ? new Date(order.paidTimestamp) : new Date(order.timestamp ?? order.createdAt),
        status:
          order.paymentStatus === 'Paid'
            ? 'PAID'
            : order.paymentStatus === 'Refunded'
            ? 'CANCELLED'
            : 'PENDING',
        customer: {
          name: order.customerName,
          phone: order.customerPhone,
          address: order.customerAddress,
        },
        items: rawItems.map((it) => {
          const qty = Number(it.qty || 1)
          const price = Number(it.unitPrice || 0)
          return {
            id: String(it.productId ?? it.name),
            name: it.name,
            variant: it.variantName,
            image: imageMap.get('id:' + String(it.productId ?? '')) || imageMap.get('name:' + it.name),
            category: it.category,
            quantity: qty,
            unitPrice: price,
            totalPrice: price * qty,
            kitchenNotes: it.note,
            selectedFlavors: it.selectedFlavors,
            extras: it.extras,
          }
        }),
        subtotal: Number(
          order.subtotal || rawItems.reduce((s, i) => s + (i.unitPrice || 0) * (i.qty || 1), 0)
        ),
        discountAmount: Number(order.discount || 0),
        taxAmount: Number(order.tax || 0),
        total: Number(order.total || 0),
        paidAmount: Number(order.paidAmount || order.total || 0),
        paymentMethod: order.paymentMethod || 'Cash',
      })
      notify(`Printed A4 invoice for #${order.id}`)
    } catch (err) {
      console.error('A4 Print Error:', err)
      notify('Failed to generate A4 invoice')
    } finally {
      setIsPrinting(false)
    }
  }

  // ── CSV Export ──────────────────────────────────────────────────────────────

  const handleExportCSV = () => {
    if (!filteredOrders.length) {
      notify('No invoices available to export.')
      return
    }

    const headers = [
      'Invoice ID',
      'Timestamp',
      'Table',
      'Service Type',
      'Customer Name',
      'Customer Phone',
      'Cashier / Server',
      'Items Count',
      'Payment Tender',
      'Subtotal',
      'Discount',
      'Tax',
      'Total Amount',
      'Payment Status',
      'Refund Reason',
    ]

    const rows = filteredOrders.map((order) => [
      order.id,
      `"${order.timestamp}"`,
      `"${order.table}"`,
      order.serviceType || 'Dine-In',
      `"${order.customerName || 'Walk-In'}"`,
      `"${order.customerPhone || ''}"`,
      `"${order.server || ''}"`,
      order.items?.reduce((s, i) => s + (i.qty || 1), 0) || 0,
      order.paymentMethod || 'Cash',
      (order.subtotal || order.total).toFixed(2),
      (order.discount || 0).toFixed(2),
      (order.tax || 0).toFixed(2),
      order.total.toFixed(2),
      order.paymentStatus || 'Paid',
      `"${order.refundReason || ''}"`,
    ])

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `Invoices_Export_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    notify(`Exported ${filteredOrders.length} invoice records to CSV`)
  }

  // ── Robust Refund / Void System (With Storage Sync & Stock Restoration) ─────

  const handleConfirmRefund = () => {
    if (!showRefundModal) return

    const targetId = showRefundModal.id
    const timestampStr = new Date().toLocaleString()
    const cleanReason = refundReason.trim() || 'Customer requested cancellation / refund'

    // 1. Update React State
    if (setOrders) {
      setOrders((current) =>
        current.map((o) =>
          o.id === targetId
            ? {
                ...o,
                paymentStatus: 'Refunded',
                status: 'Cancelled',
                refundReason: cleanReason,
                refundedAt: timestampStr,
                refundedBy: staffName,
              }
            : o
        )
      )
    }

    // 2. Persist refund to orders via the shared storage layer
    try {
      const storedOrders = readStorage<Record<string, unknown>[] | null>(
        STORAGE_KEYS.ORDERS,
        null,
        STORAGE_KEYS.ORDERS_LEGACY
      )
      if (Array.isArray(storedOrders)) {
        const updated = storedOrders.map((o) =>
          String(o.id) === String(targetId)
            ? {
                ...o,
                paymentStatus: 'Refunded',
                status: 'Cancelled',
                refundReason: cleanReason,
                refundedAt: timestampStr,
                refundedBy: staffName,
              }
            : o
        )
        writeStorage(STORAGE_KEYS.ORDERS, updated, STORAGE_KEYS.ORDERS_LEGACY)
      }
    } catch (e) {
      console.error('Error persisting refund to orders:', e)
    }

    // 3. Persist refund to invoices via the shared storage layer
    try {
      const storedInvoices = readStorage<Record<string, unknown>[] | null>(
        STORAGE_KEYS.INVOICES,
        null,
        STORAGE_KEYS.INVOICES_LEGACY
      )
      if (Array.isArray(storedInvoices)) {
        const updatedInv = storedInvoices.map((inv) =>
          String(inv.id) === String(targetId) ||
          String(inv.invoiceNumber) === String(targetId)
            ? {
                ...inv,
                paymentStatus: 'Refunded',
                status: 'CANCELLED',
                refundReason: cleanReason,
                refundedAt: timestampStr,
                refundedBy: staffName,
              }
            : inv
        )
        writeStorage(STORAGE_KEYS.INVOICES, updatedInv, STORAGE_KEYS.INVOICES_LEGACY)
      }
    } catch (e) {
      console.error('Error persisting refund to invoices:', e)
    }

    // 4. Restore inventory quantities (if recipes were mapped) via the shared layer
    try {
      const invList = readStorage<Record<string, unknown>[] | null>(
        STORAGE_KEYS.INVENTORY,
        null,
        STORAGE_KEYS.INVENTORY_LEGACY
      )
      if (Array.isArray(invList) && showRefundModal.items && showRefundModal.items.length > 0) {
        let inventoryRestored = false
        showRefundModal.items.forEach((item) => {
          const itemRecipe = (item as OrderItem & { recipe?: RecipeIngredient[] }).recipe
          if (itemRecipe && Array.isArray(itemRecipe)) {
            itemRecipe.forEach((rec: RecipeIngredient) => {
              const ingId = rec.ingredientId ?? rec.stockId
              const qtyToRestore = (Number(rec.quantity) || 0) * Number(item.qty || 1)
              const targetIng = invList.find(
                (i) =>
                  i.id === ingId ||
                  String(i.id) === String(ingId) ||
                  (rec.stockName !== undefined &&
                    String(i.name).toLowerCase() === rec.stockName.trim().toLowerCase()) ||
                  (rec.name !== undefined &&
                    String(i.name).toLowerCase() === rec.name.trim().toLowerCase())
              )
              if (targetIng) {
                const stockKey = 'stock' in targetIng ? 'stock' : 'currentStock'
                if (typeof targetIng[stockKey] === 'number') {
                  targetIng[stockKey] = (Number(targetIng[stockKey]) || 0) + qtyToRestore
                  inventoryRestored = true
                }
              }
            })
          }
        })
        if (inventoryRestored) {
          writeStorage(STORAGE_KEYS.INVENTORY, invList, STORAGE_KEYS.INVENTORY_LEGACY)
        }
      }
    } catch (e) {
      console.error('Error restoring stock upon refund:', e)
    }

    // 5. Broadcast LAN Database Update Event
    window.dispatchEvent(new Event('phoenix:database-updated'))
    window.dispatchEvent(new Event('storage'))

    notify(`Invoice #${targetId} marked as Refunded. Financial reports updated.`)
    setShowRefundModal(null)
    setRefundReason('')
    setSelectedInvoice(null)
  }

  return (
    <div className="space-y-5">
      {/* Top Header & Export Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-[22px] border border-[#dfe6e2] bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#fff0e8] text-[#ec6428]">
              <Receipt size={20} />
            </span>
            <div>
              <h1 className="text-base font-black text-[#173b35]">
                {businessProfile.name} — Invoices &amp; Ledger
              </h1>
              <p className="text-[10px] text-[#7e918c]">
                Search, inspect, reprint, and reconcile thermal receipts &amp; A4 tax invoices
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[9px] font-extrabold text-[#506c65] shadow-xs transition hover:bg-[#f6f9f7]"
          >
            <FileSpreadsheet size={14} />
            Export CSV ({filteredOrders.length})
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={DollarSign}
          label="Total Revenue"
          value={money(metrics.totalRevenue)}
          meta={`${metrics.paidCount} billed invoices`}
          tone="green"
        />
        <StatCard
          icon={Receipt}
          label="Average Ticket"
          value={money(metrics.avgTicket)}
          meta="Per paid guest order"
          tone="blue"
        />
        <StatCard
          icon={Tag}
          label="Discounts & Tax"
          value={money(metrics.totalTax)}
          meta={`Discounts: ${money(metrics.totalDiscount)}`}
          tone="orange"
        />
        <StatCard
          icon={RotateCcw}
          label="Refunds & Voids"
          value={String(metrics.refundedCount)}
          meta="Total cancelled tickets"
          tone="red"
        />
      </div>

      {/* Filter and Search Bar */}
      <section className="rounded-[22px] border border-[#dfe6e2] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#81948f]" />
            <input
              type="text"
              placeholder="Search by Invoice ID, Table, Customer Name, Phone, or Server..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-[#dfe6e2] bg-[#fbfcfb] py-2 pl-9 pr-3 text-xs font-semibold text-[#173b35] outline-none placeholder:text-[#a0adaa] focus:border-[#173b35] focus:bg-white"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Select */}
            <div className="relative">
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as DateFilter)}
                className="appearance-none rounded-xl border border-[#dfe6e2] bg-white py-1.5 pl-3 pr-7 text-[9px] font-bold text-[#173b35] outline-none"
              >
                <option value="Today">Today</option>
                <option value="Yesterday">Yesterday</option>
                <option value="Last 7 Days">Last 7 Days</option>
                <option value="This Month">This Month</option>
                <option value="All Time">All Time</option>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-2.5 text-[#81948f]" />
            </div>

            {/* Payment Method Select */}
            <div className="relative">
              <select
                value={tenderFilter}
                onChange={(e) => setTenderFilter(e.target.value as TenderFilter)}
                className="appearance-none rounded-xl border border-[#dfe6e2] bg-white py-1.5 pl-3 pr-7 text-[9px] font-bold text-[#173b35] outline-none"
              >
                <option value="All">All Tenders</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Online">Online / QR</option>
                <option value="Split">Split</option>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-2.5 text-[#81948f]" />
            </div>

            {/* Service Type Select */}
            <div className="relative">
              <select
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value as ServiceFilter)}
                className="appearance-none rounded-xl border border-[#dfe6e2] bg-white py-1.5 pl-3 pr-7 text-[9px] font-bold text-[#173b35] outline-none"
              >
                <option value="All">All Service Types</option>
                <option value="Dine-In">Dine-In</option>
                <option value="Takeaway">Takeaway</option>
                <option value="Delivery">Delivery</option>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-2.5 text-[#81948f]" />
            </div>

            {/* Status Select */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="appearance-none rounded-xl border border-[#dfe6e2] bg-white py-1.5 pl-3 pr-7 text-[9px] font-bold text-[#173b35] outline-none"
              >
                <option value="All">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Refunded">Refunded / Voided</option>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-2.5 text-[#81948f]" />
            </div>
          </div>
        </div>
      </section>

      {/* Invoice Records Table */}
      <section className="overflow-hidden rounded-[22px] border border-[#dfe6e2] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead>
              <tr className="bg-[#f8faf9] text-[8px] font-bold uppercase tracking-wider text-[#81948f]">
                <th className="px-5 py-3">Invoice #</th>
                <th>Date &amp; Time</th>
                <th>Table / Mode</th>
                <th>Customer / Server</th>
                <th>Items</th>
                <th>Tender</th>
                <th>Total</th>
                <th>Status</th>
                <th className="pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const itemCount =
                  order.items?.reduce((sum, item) => sum + (item.qty || 1), 0) || 0
                const isPaid = order.paymentStatus === 'Paid'
                const isRefunded = order.paymentStatus === 'Refunded'

                return (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedInvoice(order)}
                    className="cursor-pointer border-t border-[#edf1ef] text-[9px] transition hover:bg-[#fafcfb]"
                  >
                    <td className="px-5 py-3.5 font-black text-[#173b35]">#{order.id}</td>
                    <td className="font-semibold text-[#667c76]">{order.timestamp}</td>
                    <td>
                      <span className="font-extrabold text-[#173b35]">{order.table}</span>
                      <span className="block text-[7px] font-semibold text-[#81948f]">
                        {order.serviceType || 'Dine-In'}
                      </span>
                    </td>
                    <td>
                      <b className="block text-[#173b35]">{order.customerName || 'Walk-In'}</b>
                      <span className="block text-[7px] text-[#81948f]">
                        By {order.server || 'Cashier'}
                      </span>
                    </td>
                    <td className="font-semibold text-[#173b35]">{itemCount} items</td>
                    <td>
                      <span className="inline-flex items-center gap-1 font-bold text-[#516b64]">
                        {order.paymentMethod || 'Cash'}
                      </span>
                    </td>
                    <td className="font-black text-[#173b35]">{money(order.total)}</td>
                    <td>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[7px] font-black uppercase ${
                          isPaid
                            ? 'bg-[#e8f6ed] text-[#28845a]'
                            : isRefunded
                            ? 'bg-[#fff0ed] text-[#d45243]'
                            : 'bg-[#fff5df] text-[#a46d15]'
                        }`}
                      >
                        {isPaid && <CheckCircle2 size={9} />}
                        {isRefunded && <RotateCcw size={9} />}
                        {order.paymentStatus || 'Pending'}
                      </span>
                    </td>
                    <td className="pr-5 text-right">
                      <div
                        className="flex items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(order)}
                          className="grid h-7 w-7 place-items-center rounded-lg bg-[#f0f4f2] text-[#536f68] hover:bg-[#e2eae6]"
                          title="Preview Receipt & Invoice"
                        >
                          <Eye size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintThermal(order, '80mm')}
                          className="grid h-7 w-7 place-items-center rounded-lg bg-[#f0f4f2] text-[#173b35] hover:bg-[#e2eae6]"
                          title="Print Thermal 80mm Receipt"
                        >
                          <Printer size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintA4(order)}
                          className="grid h-7 w-7 place-items-center rounded-lg bg-[#f0f4f2] text-[#173b35] hover:bg-[#e2eae6]"
                          title="Print A4 Tax Invoice"
                        >
                          <FileText size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}

              {!filteredOrders.length && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-xs font-semibold text-[#81948f]">
                    No invoices matching the current criteria found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invoice Detail & Preview Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[24px] bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#edf1ef] p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e8f6ed] text-[#28845a]">
                  <Receipt size={18} />
                </span>
                <div>
                  <h2 className="text-base font-black text-[#173b35]">
                    Invoice #{selectedInvoice.id}
                  </h2>
                  <p className="text-[9px] text-[#81948f]">
                    {businessProfile.name} • {selectedInvoice.timestamp} • Table: {selectedInvoice.table}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Print Format Buttons */}
                <div className="flex rounded-lg bg-[#f0f4f2] p-1 text-[8px] font-bold">
                  <button
                    type="button"
                    onClick={() => handlePrintThermal(selectedInvoice, '80mm')}
                    className="flex items-center gap-1 rounded-md px-2.5 py-1 text-[#173b35] hover:bg-white"
                  >
                    <Printer size={10} />
                    80mm
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintThermal(selectedInvoice, '58mm')}
                    className="flex items-center gap-1 rounded-md px-2.5 py-1 text-[#173b35] hover:bg-white"
                  >
                    <Printer size={10} />
                    58mm
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintA4(selectedInvoice)}
                    className="flex items-center gap-1 rounded-md px-2.5 py-1 text-[#173b35] hover:bg-white"
                  >
                    <FileText size={10} />
                    A4 Tax Doc
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#536f68] hover:bg-[#e4ece8]"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Modal Content / Receipt View */}
            <div className="overflow-y-auto p-6 space-y-5">
              {/* Meta details */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl bg-[#f8faf9] p-3 text-[9px]">
                <div>
                  <span className="text-[#81948f]">Customer:</span>
                  <b className="block text-[#173b35] truncate">
                    {selectedInvoice.customerName || 'Walk-In Guest'}
                  </b>
                </div>
                <div>
                  <span className="text-[#81948f]">Phone / Mobile:</span>
                  <b className="block text-[#173b35]">{selectedInvoice.customerPhone || '—'}</b>
                </div>
                <div>
                  <span className="text-[#81948f]">Tender Method:</span>
                  <b className="block text-[#173b35]">{selectedInvoice.paymentMethod || 'Cash'}</b>
                </div>
                <div>
                  <span className="text-[#81948f]">Cashier / Server:</span>
                  <b className="block text-[#173b35]">{selectedInvoice.server || staffName}</b>
                </div>
              </div>

              {/* Items Table */}
              <div className="rounded-xl border border-[#dfe6e2] overflow-hidden">
                <table className="w-full text-left text-[9px]">
                  <thead className="bg-[#f0f4f2] font-bold text-[#657b75]">
                    <tr>
                      <th className="px-4 py-2">Item</th>
                      <th className="text-center">Qty</th>
                      <th className="text-right">Price</th>
                      <th className="pr-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedInvoice.items || []).map((item, idx) => {
                      const qty = Number(item.qty || 1)
                      const price = Number(item.unitPrice || 0)
                      return (
                        <tr key={idx} className="border-t border-[#edf1ef]">
                          <td className="px-4 py-2.5">
                            <b className="text-[#173b35]">{item.name}</b>
                            {item.variantName && (
                              <span className="ml-1 text-[8px] text-[#81948f]">({item.variantName})</span>
                            )}
                            {item.note && (
                              <p className="text-[7px] text-[#788e88] italic">• {item.note}</p>
                            )}
                          </td>
                          <td className="text-center font-bold text-[#173b35]">{qty}</td>
                          <td className="text-right text-[#657b75]">{money(price)}</td>
                          <td className="pr-4 text-right font-black text-[#173b35]">
                            {money(qty * price)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Financial Breakdown */}
              <div className="ml-auto w-64 space-y-1.5 text-[9px]">
                <div className="flex justify-between text-[#657b75]">
                  <span>Subtotal:</span>
                  <b>{money(selectedInvoice.subtotal || selectedInvoice.total)}</b>
                </div>
                {(selectedInvoice.discount || 0) > 0 && (
                  <div className="flex justify-between text-[#28845a]">
                    <span>Discount:</span>
                    <b>-{money(selectedInvoice.discount || 0)}</b>
                  </div>
                )}
                {(selectedInvoice.tax || 0) > 0 && (
                  <div className="flex justify-between text-[#657b75]">
                    <span>Taxes / GST:</span>
                    <b>+{money(selectedInvoice.tax || 0)}</b>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#173b35] pt-1.5 text-xs font-black text-[#173b35]">
                  <span>Total Billed:</span>
                  <span className="text-[#d65c25]">{money(selectedInvoice.total)}</span>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-between border-t border-[#edf1ef] p-4 bg-[#fbfcfb]">
              <div>
                {selectedInvoice.paymentStatus !== 'Refunded' ? (
                  <button
                    type="button"
                    onClick={() => setShowRefundModal(selectedInvoice)}
                    className="flex items-center gap-1.5 rounded-xl border border-[#e1785e] px-3.5 py-2 text-[9px] font-bold text-[#d45243] hover:bg-[#fff0ed]"
                  >
                    <RotateCcw size={12} />
                    Refund / Void Invoice
                  </button>
                ) : (
                  <span className="text-[9px] font-bold text-[#d45243]">
                    Refunded • {selectedInvoice.refundReason || 'Voided ticket'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintThermal(selectedInvoice, '80mm')}
                  disabled={isPrinting}
                  className="flex items-center gap-1.5 rounded-xl bg-[#173b35] px-4 py-2 text-[9px] font-extrabold text-white shadow-xs hover:bg-[#204e46] disabled:opacity-40"
                >
                  <Printer size={12} />
                  Print Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Refund Confirmation Modal */}
      {showRefundModal && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-[#0b1c19]/65 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff0ed] text-[#d45243]">
                <AlertCircle size={20} />
              </span>
              <div>
                <h3 className="text-base font-black text-[#173b35]">
                  Refund Invoice #{showRefundModal.id}
                </h3>
                <p className="mt-0.5 text-[9px] text-[#81948f]">
                  This will mark the ticket as Refunded, adjust inventory stock, and deduct{' '}
                  {money(showRefundModal.total)} from revenue reports.
                </p>
              </div>
            </div>

            <div className="my-4">
              <Field
                label="Reason for Refund / Cancellation"
                value={refundReason}
                onChange={setRefundReason}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowRefundModal(null)}
                className="flex-1 rounded-xl border border-[#dfe6e2] py-2.5 text-[9px] font-bold text-[#657b75]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRefund}
                className="flex-1 rounded-xl bg-[#d45243] py-2.5 text-[9px] font-bold text-white hover:bg-[#be4335]"
              >
                Confirm Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default InvoicesPage