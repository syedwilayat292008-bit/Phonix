import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChefHat,
  Clock3,
  Filter,
  Flame,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import type { KitchenOrder, KitchenStatus } from '../lib/data'
import { usePhoenixSync } from '../lib/sync'
import { escapeHtml } from '../utils/print'
import { StatCard } from '../components/UI'

// ─── Sound Chime Helper (Zero-dependency Web Audio API) ────────────────────────

function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, ctx.currentTime) // D5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12) // A5

    gain.gain.setValueAtTime(0.2, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start()
    osc.stop(ctx.currentTime + 0.45)
  } catch {
    /* Silent on unsupported audio policies */
  }
}

// ─── Print KOT Helper ─────────────────────────────────────────────────────────

function printKitchenTicket(order: KitchenOrder) {
  const printWindow = window.open('', '_blank', 'width=380,height=600')
  if (!printWindow) return

  const itemsHtml = order.items
    .map(
      item => `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; font-size: 15px; font-weight: bold;">
        <span>${item.qty} × ${escapeHtml(item.name)}</span>
        <span style="font-size: 11px; color: #555;">${escapeHtml(item.station || '')}</span>
      </div>
      ${
        item.note
          ? `<div style="font-size: 12px; color: #c2410c; margin-left: 20px; margin-bottom: 6px; font-style: italic;">↳ ${escapeHtml(item.note)}</div>`
          : ''
      }
    `
    )
    .join('')

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>KOT - ${escapeHtml(order.id)}</title>
        <style>
          @page { margin: 0; }
          body {
            font-family: 'Courier New', Courier, monospace;
            padding: 12px;
            width: 72mm;
            color: #000;
            background: #fff;
            margin: 0 auto;
          }
          .center { text-align: center; }
          .bold { font-weight: 900; }
          .divider { border-bottom: 2px dashed #000; margin: 10px 0; }
          .huge { font-size: 24px; font-weight: 900; }
        </style>
      </head>
      <body>
        <div class="center">
          <div class="bold" style="font-size: 18px; letter-spacing: 1px;">*** KITCHEN ORDER TICKET ***</div>
          <div class="huge" style="margin-top: 6px;">${escapeHtml(order.table.toUpperCase())}</div>
          <div style="font-size: 12px; margin-top: 2px;">Order #${escapeHtml(order.id)} | Server: ${escapeHtml(order.server || 'Main')}</div>
          <div style="font-size: 12px;">Time: ${escapeHtml(order.placed)} (${escapeHtml(order.source)})</div>
        </div>
        <div class="divider"></div>
        <div>${itemsHtml}</div>
        ${
          order.notes
            ? `<div class="divider"></div><div style="font-size: 13px; font-weight: bold; color: #b91c1c;">SPECIAL INSTRUCTIONS:<br/>${escapeHtml(order.notes)}</div>`
            : ''
        }
        <div class="divider"></div>
        <div class="center" style="font-size: 11px; font-weight: bold;">
          PHOENIX POS · LAN KDS ENGINE
        </div>
        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 400);
          }
        </script>
      </body>
    </html>
  `)
  printWindow.document.close()
}

// ─── Kitchen Page Component ───────────────────────────────────────────────────

export function KitchenPage({
  orders,
  setOrders,
  notify,
}: {
  orders: KitchenOrder[]
  setOrders: Dispatch<SetStateAction<KitchenOrder[]>>
  notify: (s: string) => void
}) {
  const [view, setView] = useState<'Board' | 'Grid' | 'History'>('Board')
  const [stationFilter, setStationFilter] = useState<string>('All Stations')
  const [search, setSearch] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(true)

  // ── Phoenix sync connection ─────────────────────────────────────────────
  const { getOrders, updateOrderStatus, subscribe } = usePhoenixSync()

  // Auto-refresh on real-time order events (synced from storage/LAN).
  // Merge synced orders into the prop-driven list (prop takes precedence,
  // sync fills gaps) — never overwrite, so prop-driven state stays authoritative.
  useEffect(() => {
    const reload = () => {
      getOrders().then((all) => {
        setOrders((current) => {
          const ids = new Set(current.map((o) => o.id))
          const merged = [...current, ...all.filter((o) => !ids.has(o.id))]
          return merged
        })
      })
    }
    reload()
    const unsub1 = subscribe('order:created', reload)
    const unsub2 = subscribe('order:status_changed', reload)
    return () => {
      unsub1()
      unsub2()
    }
  }, [subscribe, getOrders, setOrders])

  // Update order status through the sync layer (persists + broadcasts).
  const setStatus = (id: string, status: KitchenStatus) => {
    updateOrderStatus(id, status)
  }

  // Track previous count to chime on new orders
  const activeOrders = useMemo(() => orders.filter(order => !order.servedAt), [orders])
  const servedOrders = useMemo(() => orders.filter(order => !!order.servedAt), [orders])

  // Periodic clock tick so elapsed times stay accurate without mutating orders
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const elapsedMinutes = (order: KitchenOrder) =>
    Math.max(0, Math.floor((now - (order.timestamp ?? order.createdAt)) / 60000))

  useEffect(() => {
    if (activeOrders.length > 0 && soundEnabled) {
      playKitchenChime()
    }
  }, [activeOrders.length, soundEnabled])

  const columns: { status: KitchenStatus; label: string; color: string; dot: string; bg: string }[] = [
    {
      status: 'Queued',
      label: 'Queued / New',
      color: 'bg-[#fff5e8] text-[#a96516]',
      dot: 'bg-[#efa33f]',
      bg: 'bg-[#fffdfa]',
    },
    {
      status: 'Preparing',
      label: 'In Cooking',
      color: 'bg-[#edf1ff] text-[#4e61a8]',
      dot: 'bg-[#6677c8]',
      bg: 'bg-[#fafbff]',
    },
    {
      status: 'Ready',
      label: 'Ready for Runner',
      color: 'bg-[#e8f6ed] text-[#28845a]',
      dot: 'bg-[#45b77b]',
      bg: 'bg-[#f8fcf9]',
    },
  ]

  // Available station filters
  const stations = ['All Stations', 'Kitchen', 'Grill', 'Fryer', 'Bar', 'Pantry / Dessert', 'Oven']

  // Advance workflow handler
  const advance = (order: KitchenOrder) => {
    if (order.status === 'Ready') {
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      setOrders(current =>
        current.map(item =>
          item.id === order.id
            ? {
                ...item,
                servedAt: nowTime,
              }
            : item
        )
      )
      notify(`${order.id} (${order.table}) marked as served!`)
      return
    }

    const next: KitchenStatus = order.status === 'Queued' ? 'Preparing' : 'Ready'
    setOrders(current =>
      current.map(item => (item.id === order.id ? { ...item, status: next } : item))
    )
    setStatus(order.id, next)
    notify(`${order.id} moved to ${next}`)
  }

  // Toggle item-level completion
  const toggleItemComplete = (orderId: string, itemIdx: number) => {
    setOrders(current =>
      current.map(ord => {
        if (ord.id !== orderId) return ord
        const updatedItems = ord.items.map((it, idx) =>
          idx === itemIdx ? { ...it, completed: !it.completed } : it
        )
        return { ...ord, items: updatedItems }
      })
    )
  }

  // Recall served order
  const recallOrder = (orderId: string) => {
    setOrders(current =>
      current.map(ord =>
        ord.id === orderId
          ? {
              ...ord,
              servedAt: undefined,
              status: 'Ready',
            }
          : ord
      )
    )
    notify(`Order #${orderId} recalled back to kitchen display`)
  }

  // Filtered orders
  const filteredActiveOrders = useMemo(() => {
    return activeOrders.filter(order => {
      const matchesSearch =
        order.id.toLowerCase().includes(search.toLowerCase()) ||
        order.table.toLowerCase().includes(search.toLowerCase()) ||
        order.items.some(i => i.name.toLowerCase().includes(search.toLowerCase()))

      const matchesStation =
        stationFilter === 'All Stations' ||
        order.items.some(i => (i.station || 'Kitchen').toLowerCase().includes(stationFilter.toLowerCase()))

      return matchesSearch && matchesStation
    })
  }, [activeOrders, search, stationFilter])

  // Average time calculations
  const avg = Math.round(
    activeOrders.reduce((sum, o) => sum + elapsedMinutes(o), 0) / Math.max(1, activeOrders.length)
  )
  const lateOrdersCount = activeOrders.filter(o => elapsedMinutes(o) > 18 && o.status !== 'Ready').length

  return (
    <div className="space-y-5">
      {/* Top Stat Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={ReceiptText}
          label="Open tickets"
          value={String(activeOrders.length)}
          meta={`${activeOrders.filter(o => o.status === 'Queued').length} waiting to start`}
          tone="orange"
        />
        <StatCard
          icon={ChefHat}
          label="In cooking"
          value={String(activeOrders.filter(o => o.status === 'Preparing').length)}
          meta="Active on line"
          tone="blue"
        />
        <StatCard
          icon={Clock3}
          label="Avg. ticket time"
          value={`${avg} min`}
          meta="Target: under 15 min"
          tone={avg > 15 ? 'orange' : 'green'}
        />
        <StatCard
          icon={AlertTriangle}
          label="Late / Rush tickets"
          value={String(lateOrdersCount)}
          meta={lateOrdersCount > 0 ? 'Exceeds 18 min target' : 'All orders on schedule'}
          tone={lateOrdersCount > 0 ? 'red' : 'green'}
        />
      </div>

      {/* Main KDS Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#dfe6e2] bg-white p-3.5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff0e8] text-[#ec6428]">
              <Flame size={19} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-black text-[#142824]">Live Kitchen Display System</p>
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#43b779] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#43b779]" />
                </span>
              </div>
              <p className="mt-0.5 text-[9px] text-[#839590]">
                {activeOrders.length} active tickets · Real-time order sync
              </p>
            </div>
          </div>

          {/* Search bar */}
          <label className="flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-[#f8faf9] px-3 py-1.5 text-[#81948f]">
            <Search size={13} />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search table, item, or ID..."
              className="w-36 bg-transparent text-[10px] font-semibold outline-none sm:w-48"
            />
            {search && (
              <button onClick={() => setSearch('')}>
                <X size={12} />
              </button>
            )}
          </label>
        </div>

        {/* View Switcher & Audio */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSoundEnabled(prev => !prev)}
            title={soundEnabled ? 'Mute Chime' : 'Enable Chime'}
            className={`grid h-8 w-8 place-items-center rounded-xl border transition ${
              soundEnabled
                ? 'border-[#cce5d8] bg-[#eaf5ef] text-[#2d9360]'
                : 'border-[#dfe6e2] bg-[#f0f4f2] text-[#81948f]'
            }`}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>

          <div className="flex rounded-xl bg-[#f0f4f2] p-1">
            {(['Board', 'Grid', 'History'] as const).map(item => (
              <button
                key={item}
                onClick={() => setView(item)}
                className={`rounded-lg px-3.5 py-1.5 text-[9px] font-extrabold transition ${
                  view === item
                    ? 'bg-white text-[#173b35] shadow-sm'
                    : 'text-[#81948f] hover:text-[#173b35]'
                }`}
              >
                {item === 'History' ? `Served (${servedOrders.length})` : `${item} view`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Station Filter Pills (Hidden on History View) */}
      {view !== 'History' && (
        <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#dfe6e2] bg-white px-4 py-2 shadow-sm">
          <span className="flex items-center gap-1 mr-1 text-[8px] font-extrabold uppercase tracking-wider text-[#81948f]">
            <Filter size={11} /> Station:
          </span>
          {stations.map(st => (
            <button
              key={st}
              onClick={() => setStationFilter(st)}
              className={`rounded-full px-3 py-1 text-[9px] font-extrabold transition ${
                stationFilter === st
                  ? 'bg-[#173b35] text-white shadow-sm'
                  : 'bg-[#f4f7f5] text-[#61766f] hover:bg-[#e8eeea]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      )}

      {/* ── View: Board (Kanban Columns) ────────────────────────────────────────── */}
      {view === 'Board' && (
        <div className="grid gap-4 xl:grid-cols-3">
          {columns.map(column => {
            const columnOrders = filteredActiveOrders.filter(o => o.status === column.status)

            return (
              <section
                key={column.status}
                className="flex flex-col rounded-[24px] border border-[#dfe6e2] bg-[#f2f6f4]/80 p-3 shadow-sm"
              >
                <div className="mb-3 flex items-center justify-between px-1 py-1">
                  <h2 className="flex items-center gap-2 text-xs font-black text-[#142824]">
                    <span className={`h-2.5 w-2.5 rounded-full ${column.dot}`} />
                    {column.label}
                  </h2>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[9px] font-black text-[#233934] shadow-sm">
                    {columnOrders.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto max-h-[75vh] pr-0.5">
                  {columnOrders.map(order => (
                    <KitchenCard
                      key={order.id}
                      order={order}
                      elapsed={elapsedMinutes(order)}
                      statusStyle={column.color}
                      onAdvance={() => advance(order)}
                      onToggleItem={idx => toggleItemComplete(order.id, idx)}
                      onPrint={() => printKitchenTicket(order)}
                    />
                  ))}

                  {columnOrders.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-[#cbd6d2] bg-white/60 p-10 text-center text-[10px] font-bold text-[#91a19d]">
                      No {column.status.toLowerCase()} orders
                    </div>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* ── View: Grid / Compact List ───────────────────────────────────────────── */}
      {view === 'Grid' && (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredActiveOrders.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[#cbd6d2] bg-white p-12 text-center text-xs font-bold text-[#81948f]">
              No active kitchen orders match your search or station filter.
            </div>
          ) : (
            filteredActiveOrders.map(order => (
              <KitchenCard
                key={order.id}
                order={order}
                elapsed={elapsedMinutes(order)}
                statusStyle={
                  order.status === 'Queued'
                    ? 'bg-[#fff5e8] text-[#a96516]'
                    : order.status === 'Preparing'
                    ? 'bg-[#edf1ff] text-[#4e61a8]'
                    : 'bg-[#e8f6ed] text-[#28845a]'
                }
                onAdvance={() => advance(order)}
                onToggleItem={idx => toggleItemComplete(order.id, idx)}
                onPrint={() => printKitchenTicket(order)}
              />
            ))
          )}
        </div>
      )}

      {/* ── View: History / Served ──────────────────────────────────────────────── */}
      {view === 'History' && (
        <div className="overflow-hidden rounded-[24px] border border-[#dfe6e2] bg-white shadow-sm">
          <div className="border-b border-[#eef2f0] bg-[#fafcfb] px-5 py-3 text-[11px] font-extrabold text-[#173b35]">
            Recently Served Orders ({servedOrders.length})
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="bg-[#f8faf9] text-[9px] font-bold uppercase tracking-wider text-[#82958f]">
                  <th className="px-5 py-3">Order ID</th>
                  <th>Table</th>
                  <th>Placed / Served At</th>
                  <th>Total Time</th>
                  <th>Items</th>
                  <th className="pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {servedOrders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-[10px] text-[#879994]">
                      No orders have been marked as served yet in this session.
                    </td>
                  </tr>
                )}
                {servedOrders.map(order => (
                  <tr
                    key={order.id}
                    className="border-t border-[#edf1ef] text-[10px] transition hover:bg-[#fbfcfb]"
                  >
                    <td className="px-5 py-3.5 font-black text-[#142824]">{order.id}</td>
                    <td className="font-extrabold text-[#233934]">{order.table}</td>
                    <td className="text-[#627771]">
                      {order.placed} → <b className="text-[#28845a]">{order.servedAt || 'Done'}</b>
                    </td>
                    <td className="font-semibold text-[#627771]">{elapsedMinutes(order)} min</td>
                    <td className="max-w-xs truncate text-[#233934]">
                      {order.items.map(i => `${i.qty}× ${i.name}`).join(', ')}
                    </td>
                    <td className="pr-5 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => printKitchenTicket(order)}
                          title="Print Ticket"
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[#f0f4f2] text-[#61766f] hover:text-[#173b35]"
                        >
                          <Printer size={13} />
                        </button>
                        <button
                          onClick={() => recallOrder(order.id)}
                          className="flex items-center gap-1 rounded-lg bg-[#eaf5ef] px-3 py-1.5 text-[9px] font-extrabold text-[#28845a] hover:bg-[#d8eee1]"
                        >
                          <RotateCcw size={12} /> Recall
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Kitchen Card Component ───────────────────────────────────────────────────

function KitchenCard({
  order,
  elapsed,
  statusStyle,
  onAdvance,
  onToggleItem,
  onPrint,
}: {
  order: KitchenOrder
  elapsed: number
  statusStyle: string
  onAdvance: () => void
  onToggleItem: (idx: number) => void
  onPrint: () => void
}) {
  const isLate = elapsed > 18 && order.status !== 'Ready'
  const isWarning = elapsed > 10 && elapsed <= 18 && order.status !== 'Ready'

  return (
    <article
      className={`flex flex-col justify-between rounded-[22px] border bg-white p-4 shadow-sm transition hover:shadow-md ${
        isLate ? 'border-[#fca5a5] ring-1 ring-[#ef4444]' : 'border-[#dfe6e2]'
      }`}
    >
      <div>
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-black text-[#142824]">{order.id}</p>
              {isLate && (
                <span className="flex items-center gap-1 rounded-md bg-[#fee2e2] px-1.5 py-0.5 text-[8px] font-black text-[#dc2626]">
                  <Zap size={10} /> RUSH
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[8px] font-bold text-[#7f928d]">
              {order.placed} • {order.source}
              {order.server && ` • Host: ${order.server}`}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onPrint}
              title="Print KOT chit"
              className="grid h-7 w-7 place-items-center rounded-lg bg-[#f0f4f2] text-[#61766f] hover:bg-[#e4ece8] hover:text-[#173b35]"
            >
              <Printer size={12} />
            </button>
            <span className={`rounded-full px-2.5 py-1 text-[8px] font-black uppercase tracking-wider ${statusStyle}`}>
              {order.status}
            </span>
          </div>
        </div>

        {/* Table & Timer Banner */}
        <div className="my-2.5 flex items-center justify-between rounded-xl bg-[#f3f6f4] px-3 py-2">
          <span className="flex items-center gap-1.5 text-[10px] font-black text-[#173b35]">
            <Store size={13} className="text-[#ec6428]" />
            {order.table}
          </span>
          <span
            className={`flex items-center gap-1 text-[9px] font-black ${
              isLate ? 'text-[#dc2626]' : isWarning ? 'text-[#d97706]' : 'text-[#28845a]'
            }`}
          >
            <Clock3 size={12} />
            {elapsed} min elapsed
          </span>
        </div>

        {/* Order Notes Banner */}
        {order.notes && (
          <div className="mb-2.5 rounded-xl border border-[#fed7aa] bg-[#fffaf5] px-2.5 py-1.5 text-[9px] font-bold text-[#c2410c]">
            ⚠️ Note: {order.notes}
          </div>
        )}

        {/* Item List with completion toggle */}
        <div className="space-y-2 py-1">
          {order.items.map((item, idx) => (
            <div
              key={idx}
              onClick={() => onToggleItem(idx)}
              className="group flex cursor-pointer items-start justify-between rounded-xl p-1.5 transition hover:bg-[#f6f9f7]"
            >
              <div className="flex items-start gap-2">
                <span
                  className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-md border text-white transition ${
                    item.completed ? 'border-[#2d9360] bg-[#2d9360]' : 'border-[#cfded8] bg-white'
                  }`}
                >
                  {item.completed && <Check size={11} strokeWidth={3} />}
                </span>
                <div>
                  <p
                    className={`text-[11px] font-extrabold transition ${
                      item.completed ? 'text-[#9eb1ac] line-through' : 'text-[#1e342f]'
                    }`}
                  >
                    <span className="mr-1.5 font-black text-[#ec6428]">{item.qty}×</span>
                    {item.name}
                  </p>
                  {item.note && (
                    <p className="mt-0.5 text-[8px] font-semibold text-[#bc6b41]">↳ {item.note}</p>
                  )}
                </div>
              </div>

              {item.station && (
                <span className="rounded-md bg-[#edf2ef] px-1.5 py-0.5 text-[8px] font-bold text-[#627771]">
                  {item.station}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Advance Order Button */}
      <button
        onClick={onAdvance}
        className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[10px] font-extrabold shadow-sm transition active:scale-[0.98] ${
          order.status === 'Ready'
            ? 'bg-[#e8f6ed] text-[#28845a] hover:bg-[#d8efe1]'
            : order.status === 'Preparing'
            ? 'bg-[#173b35] text-white hover:bg-[#122e29]'
            : 'bg-[#ec6428] text-white hover:bg-[#d9561e]'
        }`}
      >
        {order.status === 'Queued' ? (
          <>
            <ChefHat size={14} /> Start preparing
          </>
        ) : order.status === 'Preparing' ? (
          <>
            <CheckCheck size={14} /> Mark ready to serve
          </>
        ) : (
          <>
            <ShoppingBag size={14} /> Mark served • Send to cashier
          </>
        )}
      </button>
    </article>
  )
}