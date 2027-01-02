import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Coffee,
  LayoutGrid,
  List,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Search,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  X
} from 'lucide-react'
import { Field, StatCard } from '../components/UI'
import type { KitchenOrder } from '../lib/data'
import { money } from '../lib/data'
import { usePhoenixSync } from '../lib/sync'

export type TableStatus = 'Available' | 'Occupied' | 'Reserved' | 'Cleaning'
export type Floor = 'Main Hall' | 'Patio' | 'Upper Floor'

export type RestaurantTable = {
  id: number
  name: string
  floor: Floor
  seats: number
  status: TableStatus
  shape: 'round' | 'square' | 'long'
  guests?: number
  server?: string
  seatedAt?: string
  elapsed?: number
  orderTotal?: number
  orderId?: string
  reservation?: {
    guest: string
    time: string
    phone: string
    party: number
  }
}

export type Reservation = {
  id: number
  guest: string
  time: string
  party: number
  tableId: number
  phone: string
  status: 'Confirmed' | 'Arrived' | 'Cancelled'
}

const DEFAULT_INITIAL_TABLES: RestaurantTable[] = [
  { id: 1, name: 'T01', floor: 'Main Hall', seats: 2, status: 'Occupied', shape: 'square', guests: 2, server: 'Rahul Sharma', seatedAt: '12:15 PM', elapsed: 28, orderTotal: 42.5 },
  { id: 2, name: 'T02', floor: 'Main Hall', seats: 4, status: 'Available', shape: 'square' },
  { id: 3, name: 'T03', floor: 'Main Hall', seats: 4, status: 'Occupied', shape: 'round', guests: 3, server: 'Priya Patel', seatedAt: '12:30 PM', elapsed: 13, orderTotal: 68.0 },
  { id: 4, name: 'T04', floor: 'Main Hall', seats: 6, status: 'Reserved', shape: 'long', reservation: { guest: 'Vikram Mehta', time: '1:15 PM', phone: '+91 98765 43210', party: 5 } },
  { id: 5, name: 'T05', floor: 'Main Hall', seats: 4, status: 'Cleaning', shape: 'square' },
  { id: 6, name: 'P01', floor: 'Patio', seats: 2, status: 'Available', shape: 'round' },
  { id: 7, name: 'P02', floor: 'Patio', seats: 4, status: 'Occupied', shape: 'square', guests: 4, server: 'Rahul Sharma', seatedAt: '12:05 PM', elapsed: 38, orderTotal: 94.2 },
  { id: 8, name: 'P03', floor: 'Patio', seats: 6, status: 'Available', shape: 'long' },
  { id: 9, name: 'U01', floor: 'Upper Floor', seats: 8, status: 'Reserved', shape: 'long', reservation: { guest: 'Aman Verma', time: '2:00 PM', phone: '+91 91234 56789', party: 8 } },
  { id: 10, name: 'U02', floor: 'Upper Floor', seats: 4, status: 'Available', shape: 'round' },
  { id: 11, name: 'U03', floor: 'Upper Floor', seats: 2, status: 'Available', shape: 'square' }
]

const DEFAULT_INITIAL_RESERVATIONS: Reservation[] = [
  { id: 101, guest: 'Vikram Mehta', time: '1:15 PM', party: 5, tableId: 4, phone: '+91 98765 43210', status: 'Confirmed' },
  { id: 102, guest: 'Aman Verma', time: '2:00 PM', party: 8, tableId: 9, phone: '+91 91234 56789', status: 'Confirmed' }
]

const statusStyle: Record<TableStatus, { card: string; badge: string; dot: string; chair: string }> = {
  Available: {
    card: 'border-[#cfe4d8] bg-white hover:border-[#56b983]',
    badge: 'bg-[#e8f6ed] text-[#28845a]',
    dot: 'bg-[#44b77a]',
    chair: 'bg-[#dff2e7] text-[#2d8e60]'
  },
  Occupied: {
    card: 'border-[#f0cdbd] bg-[#fffdfb] hover:border-[#ec7a45]',
    badge: 'bg-[#fff0e8] text-[#d65c25]',
    dot: 'bg-[#f36b2b]',
    chair: 'bg-[#fde4d8] text-[#d65c25]'
  },
  Reserved: {
    card: 'border-[#d9dff2] bg-[#fdfdff] hover:border-[#7488c7]',
    badge: 'bg-[#edf1ff] text-[#5368ad]',
    dot: 'bg-[#6579bf]',
    chair: 'bg-[#e5eafb] text-[#5368ad]'
  },
  Cleaning: {
    card: 'border-[#e4dfc8] bg-[#fffef9] hover:border-[#c3a84e]',
    badge: 'bg-[#f8f3dc] text-[#8b742a]',
    dot: 'bg-[#bea447]',
    chair: 'bg-[#f2ecd0] text-[#8b742a]'
  }
}

interface TablesPageProps {
  notify: (message: string) => void
  onOpenPOS: (table: string, guests: number) => void
  staffName: string
  orders: KitchenOrder[]
}

export function TablesPage({ notify, onOpenPOS, staffName, orders }: TablesPageProps) {
  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getOrders, subscribe } = usePhoenixSync()
  const [syncOrders, setSyncOrders] = useState<KitchenOrder[]>([])

  // Keep active dine-in orders in sync with the shared database.
  useEffect(() => {
    const refresh = () => {
      getOrders().then(setSyncOrders)
    }
    const unsub = subscribe('order:created', refresh)
    const unsubPay = subscribe('payment:settled', refresh)
    refresh()
    return () => {
      unsub()
      unsubPay()
    }
  }, [subscribe, getOrders])

  // Prop orders take precedence; sync orders fill gaps (empty on mount → no change).
  const mergedOrders = useMemo(() => {
    const ids = new Set(orders.map(o => o.id))
    return [...orders, ...syncOrders.filter(o => !ids.has(o.id))]
  }, [orders, syncOrders])

  const [tables, setTables] = useState<RestaurantTable[]>(() => {
    try {
      const saved = localStorage.getItem('phoenix-live-tables')
      return saved ? JSON.parse(saved) : DEFAULT_INITIAL_TABLES
    } catch {
      return DEFAULT_INITIAL_TABLES
    }
  })

  const [reservations, setReservations] = useState<Reservation[]>(() => {
    try {
      const saved = localStorage.getItem('phoenix-live-reservations')
      return saved ? JSON.parse(saved) : DEFAULT_INITIAL_RESERVATIONS
    } catch {
      return DEFAULT_INITIAL_RESERVATIONS
    }
  })

  const [floor, setFloor] = useState<'All floors' | Floor>('All floors')
  const [statusFilter, setStatusFilter] = useState<'All' | TableStatus>('All')
  const [view, setView] = useState<'Floor' | 'List'>('Floor')
  const [search, setSearch] = useState('')
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showReservationModal, setShowReservationModal] = useState(false)
  // Live clock for occupied-table elapsed display (pure, ticking)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  // Persist floor & reservation updates
  useEffect(() => {
    localStorage.setItem('phoenix-live-tables', JSON.stringify(tables))
  }, [tables])

  useEffect(() => {
    localStorage.setItem('phoenix-live-reservations', JSON.stringify(reservations))
  }, [reservations])

  // Real-time synchronization of active table bills from live unpaid orders
  const synchronizedTables = useMemo(() => {
    return tables.map(table => {
      // Find latest unpaid active order matching this table
      const activeOrder = [...mergedOrders].reverse().find(
        o => o.table === table.name && o.paymentStatus !== 'Paid'
      )

      if (activeOrder && table.status !== 'Cleaning') {
        const orderTime = new Date(activeOrder.timestamp ?? activeOrder.createdAt).getTime()
        const elapsedMins = Math.max(1, Math.floor((now - orderTime) / 60000))
        return {
          ...table,
          status: 'Occupied' as TableStatus,
          guests: table.guests || activeOrder.items.reduce((s, i) => s + (i.qty || 1), 1),
          server: activeOrder.server || table.server || staffName,
          orderTotal: activeOrder.total,
          orderId: activeOrder.id,
          elapsed: elapsedMins
        }
      }
      return table
    })
  }, [tables, mergedOrders, staffName, now])

  // Filtered tables for view
  const visibleTables = useMemo(() => {
    return synchronizedTables.filter(table => {
      const matchesFloor = floor === 'All floors' || table.floor === floor
      const matchesStatus = statusFilter === 'All' || table.status === statusFilter
      const query = search.toLowerCase().trim()
      const matchesSearch =
        !query ||
        table.name.toLowerCase().includes(query) ||
        table.server?.toLowerCase().includes(query) ||
        table.reservation?.guest.toLowerCase().includes(query)

      return matchesFloor && matchesStatus && matchesSearch
    })
  }, [synchronizedTables, floor, statusFilter, search])

  // Summary Metrics
  const totalSeats = useMemo(() => synchronizedTables.reduce((sum, t) => sum + t.seats, 0), [synchronizedTables])
  const seatedGuests = useMemo(() => synchronizedTables.reduce((sum, t) => sum + (t.status === 'Occupied' ? (t.guests || 0) : 0), 0), [synchronizedTables])
  const occupiedCount = useMemo(() => synchronizedTables.filter(t => t.status === 'Occupied').length, [synchronizedTables])
  const availableCount = useMemo(() => synchronizedTables.filter(t => t.status === 'Available').length, [synchronizedTables])
  const openSeatsCount = useMemo(() => synchronizedTables.filter(t => t.status === 'Available').reduce((sum, t) => sum + t.seats, 0), [synchronizedTables])
  const activeBookings = useMemo(() => reservations.filter(r => r.status === 'Confirmed'), [reservations])

  // Handlers
  const handleUpdateTable = (id: number, changes: Partial<RestaurantTable>) => {
    setTables(current =>
      current.map(table => (table.id === id ? { ...table, ...changes } : table))
    )
    setSelectedTable(current => (current?.id === id ? { ...current, ...changes } : current))
  }

  const handleSeatTable = (table: RestaurantTable, guests: number) => {
    handleUpdateTable(table.id, {
      status: 'Occupied',
      guests,
      server: staffName,
      seatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      elapsed: 0,
      orderTotal: 0,
      orderId: undefined,
      reservation: undefined
    })

    setReservations(current =>
      current.map(r => (r.tableId === table.id && r.status === 'Confirmed' ? { ...r, status: 'Arrived' } : r))
    )

    notify(`${table.name} seated with ${guests} guest${guests === 1 ? '' : 's'}`)
  }

  const handleMarkClean = (table: RestaurantTable) => {
    handleUpdateTable(table.id, {
      status: 'Available',
      guests: undefined,
      server: undefined,
      seatedAt: undefined,
      elapsed: undefined,
      orderTotal: undefined,
      orderId: undefined
    })
    notify(`${table.name} is sanitized and ready for service`)
  }

  const handleAddTable = (tableData: Omit<RestaurantTable, 'id'>) => {
    const nextId = tables.length > 0 ? Math.max(...tables.map(t => t.id), 0) + 1 : 1
    setTables(current => [...current, { ...tableData, id: nextId }])
    setShowAddModal(false)
    notify(`Added ${tableData.name} (${tableData.seats} seats) to ${tableData.floor}`)
  }

  const handleAddReservation = (resData: Omit<Reservation, 'id' | 'status'>) => {
    const nextId = reservations.length > 0 ? Math.max(...reservations.map(r => r.id), 0) + 1 : 101
    setReservations(current => [...current, { ...resData, id: nextId, status: 'Confirmed' }])

    const targetTable = tables.find(t => t.id === resData.tableId)
    if (targetTable && targetTable.status === 'Available') {
      handleUpdateTable(targetTable.id, {
        status: 'Reserved',
        reservation: {
          guest: resData.guest,
          time: resData.time,
          phone: resData.phone,
          party: resData.party
        }
      })
    }

    setShowReservationModal(false)
    notify(`Reservation confirmed for ${resData.guest} (${resData.time})`)
  }

  const handleDeleteTable = (tableId: number, tableName: string) => {
    if (confirm(`Remove table ${tableName} from the floor plan?`)) {
      setTables(current => current.filter(t => t.id !== tableId))
      setSelectedTable(null)
      notify(`${tableName} removed from dining layout`)
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Level Dining Statistics */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={LayoutGrid}
          label="Total Tables"
          value={String(tables.length)}
          meta={`${totalSeats} dining seats across 3 areas`}
          tone="blue"
        />
        <StatCard
          icon={UtensilsCrossed}
          label="Occupied Tables"
          value={`${occupiedCount} tables`}
          meta={`${seatedGuests} guests currently dining`}
          tone="orange"
        />
        <StatCard
          icon={Check}
          label="Available Tables"
          value={`${availableCount} tables`}
          meta={`${openSeatsCount} open seats ready to seat`}
          tone="green"
        />
        <StatCard
          icon={CalendarDays}
          label="Reservations"
          value={String(activeBookings.length)}
          meta={activeBookings.length ? `Next arrival: ${activeBookings[0].time}` : 'No upcoming bookings'}
          tone="red"
        />
      </div>

      {/* Main Floor Grid Layout & Side Sidebar */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Floor Canvas Section */}
        <section className="overflow-hidden rounded-[22px] border border-[#dfe6e2] bg-white">
          <div className="border-b border-[#e8eeeb] p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#ec6428]">Dining Room</p>
                <h2 className="mt-1 text-base font-extrabold text-[#173b35]">Live Floor Overview & Seating</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-3 text-[#839590] focus-within:border-[#173b35]">
                  <Search size={14} />
                  <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search table, server, guest..."
                    className="w-full bg-transparent py-2.5 text-[10px] font-semibold text-[#173b35] outline-none placeholder:text-[#a1afab]"
                  />
                </label>
                <button
                  onClick={() => setShowReservationModal(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#dfe6e2] bg-white px-3.5 py-2.5 text-[9px] font-extrabold text-[#506c65] shadow-xs hover:bg-[#f6f9f7]"
                >
                  <CalendarDays size={14} />
                  Book Table
                </button>
                <button
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-3.5 py-2.5 text-[9px] font-extrabold text-white shadow-xs hover:bg-[#e0591b]"
                >
                  <Plus size={14} />
                  Add Table
                </button>
              </div>
            </div>

            {/* Sub-Filters: Floor Selector + View Toggles */}
            <div className="mt-4 flex flex-col justify-between gap-3 border-t border-[#eef2f0] pt-4 md:flex-row md:items-center">
              <div className="flex gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {(['All floors', 'Main Hall', 'Patio', 'Upper Floor'] as const).map(item => (
                  <button
                    key={item}
                    onClick={() => setFloor(item)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-[9px] font-bold transition ${
                      floor === item
                        ? 'bg-[#173b35] text-white shadow-xs'
                        : 'bg-[#f1f5f3] text-[#657b75] hover:bg-[#e4ece8]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg bg-[#f0f4f2] p-1">
                  <button
                    onClick={() => setView('Floor')}
                    aria-label="Floor plan view"
                    className={`grid h-7 w-7 place-items-center rounded-md ${
                      view === 'Floor' ? 'bg-white text-[#173b35] shadow-xs' : 'text-[#8a9b97] hover:text-[#173b35]'
                    }`}
                  >
                    <LayoutGrid size={13} />
                  </button>
                  <button
                    onClick={() => setView('List')}
                    aria-label="List view"
                    className={`grid h-7 w-7 place-items-center rounded-md ${
                      view === 'List' ? 'bg-white text-[#173b35] shadow-xs' : 'text-[#8a9b97] hover:text-[#173b35]'
                    }`}
                  >
                    <List size={13} />
                  </button>
                </div>

                <div className="relative">
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value as 'All' | TableStatus)}
                    className="appearance-none rounded-lg border border-[#dfe6e2] bg-white py-1.5 pl-3 pr-7 text-[9px] font-bold text-[#60766f] outline-none"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Available">Available</option>
                    <option value="Occupied">Occupied</option>
                    <option value="Reserved">Reserved</option>
                    <option value="Cleaning">Cleaning</option>
                  </select>
                  <ChevronDown size={11} className="pointer-events-none absolute right-2 top-2.5 text-[#81948f]" />
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Layout Canvas */}
          <div className="bg-[#f7f9f8] p-4 sm:p-5">
            {/* Status Legend */}
            <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2">
              {(['Available', 'Occupied', 'Reserved', 'Cleaning'] as TableStatus[]).map(statusItem => (
                <button
                  key={statusItem}
                  onClick={() => setStatusFilter(statusFilter === statusItem ? 'All' : statusItem)}
                  className="flex items-center gap-1.5 text-[8px] font-bold text-[#6e827c] hover:opacity-80"
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${statusStyle[statusItem].dot}`} />
                  {statusItem}
                  <span className="text-[#a1afab]">
                    ({synchronizedTables.filter(t => t.status === statusItem).length})
                  </span>
                </button>
              ))}
            </div>

            {view === 'Floor' ? (
              <div className="relative min-h-[500px] overflow-hidden rounded-[20px] border border-[#dce5e1] bg-[#eef3f0] p-4 sm:p-6">
                <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(#d4ded9_1px,transparent_1px),linear-gradient(90deg,#d4ded9_1px,transparent_1px)] [background-size:28px_28px]" />

                <div className="relative mb-5 flex items-center justify-between rounded-xl border border-[#dae4df] bg-white/95 px-4 py-2.5 backdrop-blur">
                  <div className="flex items-center gap-2">
                    <MapPin size={14} className="text-[#ec6428]" />
                    <span className="text-[10px] font-extrabold text-[#173b35]">
                      {floor === 'All floors' ? 'All Dining Sections' : floor}
                    </span>
                  </div>
                  <span className="text-[8px] font-semibold text-[#81948f]">
                    Click any table to open seat controls & bill preview
                  </span>
                </div>

                <div className="relative grid auto-rows-[148px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {visibleTables.map(table => (
                    <TableTile
                      key={table.id}
                      table={table}
                      onClick={() => setSelectedTable(table)}
                    />
                  ))}
                </div>

                {!visibleTables.length && <EmptyTablesState />}
              </div>
            ) : (
              /* Table List View */
              <div className="overflow-x-auto rounded-[18px] border border-[#dce5e1] bg-white">
                <table className="w-full min-w-[680px] text-left">
                  <thead>
                    <tr className="bg-[#edf2ef] text-[8px] font-bold uppercase tracking-[.12em] text-[#7d918a]">
                      <th className="px-4 py-3">Table</th>
                      <th>Area</th>
                      <th>Status</th>
                      <th>Capacity</th>
                      <th>Guest / Server</th>
                      <th>Bill / Session</th>
                      <th className="pr-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleTables.map(table => (
                      <tr
                        key={table.id}
                        onClick={() => setSelectedTable(table)}
                        className="cursor-pointer border-t border-[#edf1ef] text-[9px] hover:bg-[#fafcfb]"
                      >
                        <td className="px-4 py-3.5">
                          <b className="text-[11px] font-black text-[#173b35]">{table.name}</b>
                        </td>
                        <td className="text-[#637a74]">{table.floor}</td>
                        <td>
                          <StatusBadge status={table.status} />
                        </td>
                        <td>
                          <span className="flex items-center gap-1 font-semibold text-[#173b35]">
                            <Users size={12} className="text-[#81948f]" />
                            {table.seats} seats
                          </span>
                        </td>
                        <td>
                          <b className="text-[#173b35]">
                            {table.reservation?.guest || table.server || '—'}
                          </b>
                          {table.guests ? (
                            <span className="ml-1 text-[#8a9b97]">({table.guests} seated)</span>
                          ) : null}
                        </td>
                        <td className="font-bold text-[#173b35]">
                          {table.status === 'Occupied'
                            ? `${money(table.orderTotal || 0)} (${table.elapsed || 0}m)`
                            : table.reservation?.time || '—'}
                        </td>
                        <td className="pr-4 text-right">
                          <button
                            onClick={e => {
                              e.stopPropagation()
                              setSelectedTable(table)
                            }}
                            className="inline-grid h-7 w-7 place-items-center rounded-lg bg-[#f0f4f2] text-[#536f68] hover:bg-[#e4ece8]"
                          >
                            <MoreHorizontal size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!visibleTables.length && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-xs font-semibold text-[#81948f]">
                          No tables found matching current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Right Sidebar: Upcoming Reservations & Capacity Meter */}
        <aside className="space-y-4 xl:sticky xl:top-[90px]">
          {/* Confirmed Bookings Feed */}
          <section className="rounded-[22px] border border-[#dfe6e2] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-[12px] font-extrabold text-[#173b35]">Upcoming Reservations</h2>
                <p className="mt-0.5 text-[8px] text-[#879994]">Today’s confirmed guest arrivals</p>
              </div>
              <span className="rounded-full bg-[#edf1ff] px-2 py-0.5 text-[8px] font-black text-[#5368ad]">
                {activeBookings.length}
              </span>
            </div>

            <div className="space-y-2">
              {activeBookings.slice(0, 4).map((reservation, index) => {
                const assignedTable = tables.find(t => t.id === reservation.tableId)
                return (
                  <button
                    key={reservation.id}
                    onClick={() => setSelectedTable(assignedTable || null)}
                    className="flex w-full items-center gap-3 rounded-xl border border-[#e4eae7] p-2.5 text-left transition hover:border-[#8da1d2] hover:bg-[#fafbff]"
                  >
                    <div
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-black text-[9px] ${
                        index === 0 ? 'bg-[#fff0e8] text-[#dd6028]' : 'bg-[#edf1ff] text-[#586daf]'
                      }`}
                    >
                      {reservation.time.replace(/ (AM|PM)/, '')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-extrabold text-[#173b35]">{reservation.guest}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[8px] text-[#7d918a]">
                        <Users size={10} />
                        {reservation.party} guests • {assignedTable?.name || 'Table Unassigned'}
                      </p>
                    </div>
                    <ChevronDown size={12} className="-rotate-90 text-[#94a39f]" />
                  </button>
                )
              })}

              {!activeBookings.length && (
                <p className="py-4 text-center text-[9px] text-[#81948f]">No pending bookings for today.</p>
              )}
            </div>

            <button
              onClick={() => setShowReservationModal(true)}
              className="mt-3 w-full rounded-xl bg-[#f1f5f3] py-2 text-[9px] font-bold text-[#536f68] hover:bg-[#e4ece8]"
            >
              + Create New Booking
            </button>
          </section>

          {/* Seating Capacity Meter */}
          <section className="overflow-hidden rounded-[22px] bg-[#173b35] p-4 text-white shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[8px] font-bold uppercase tracking-[.13em] text-[#f59a70]">Floor Occupancy</p>
                <p className="mt-1 text-2xl font-black">
                  {totalSeats > 0 ? Math.round((seatedGuests / totalSeats) * 100) : 0}%
                </p>
                <p className="mt-0.5 text-[8px] text-white/50">
                  {seatedGuests} of {totalSeats} total seats occupied
                </p>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">
                <Users size={16} />
              </span>
            </div>

            <div className="my-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#f36b2b] transition-all duration-300"
                style={{ width: `${totalSeats > 0 ? (seatedGuests / totalSeats) * 100 : 0}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-2.5 text-center text-[8px]">
              <div>
                <b className="text-xs font-black">{seatedGuests}</b>
                <p className="text-white/40">Seated</p>
              </div>
              <div>
                <b className="text-xs font-black">{openSeatsCount}</b>
                <p className="text-white/40">Open Seats</p>
              </div>
              <div>
                <b className="text-xs font-black">{activeBookings.length}</b>
                <p className="text-white/40">Bookings</p>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {/* Selected Table Drawer Management */}
      {selectedTable && (
        <TableDetailsDrawer
          table={selectedTable}
          order={[...mergedOrders].reverse().find(o => o.table === selectedTable.name && o.paymentStatus !== 'Paid')}
          onClose={() => setSelectedTable(null)}
          onSeat={handleSeatTable}
          onUpdate={handleUpdateTable}
          onReady={handleMarkClean}
          onReserve={() => {
            setSelectedTable(null)
            setShowReservationModal(true)
          }}
          onOpenPOS={onOpenPOS}
          onDelete={() => handleDeleteTable(selectedTable.id, selectedTable.name)}
          notify={notify}
        />
      )}

      {/* Add Table Modal */}
      {showAddModal && (
        <AddTableModal
          tables={tables}
          onClose={() => setShowAddModal(false)}
          onSave={handleAddTable}
        />
      )}

      {/* Reservation Modal */}
      {showReservationModal && (
        <ReservationModal
          tables={tables}
          onClose={() => setShowReservationModal(false)}
          onSave={handleAddReservation}
        />
      )}
    </div>
  )
}

/**
 * Visual Table Tile Tile (Geometric Layout)
 */
function TableTile({
  table,
  onClick
}: {
  table: RestaurantTable
  onClick: () => void
}) {
  const style = statusStyle[table.status]
  const chairCount = Math.min(table.seats, 8)

  return (
    <button
      onClick={onClick}
      className={`group relative flex flex-col items-center justify-center overflow-hidden rounded-[18px] border p-2.5 text-center shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md ${style.card}`}
    >
      <span
        className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-wider ${style.badge}`}
      >
        {table.status}
      </span>

      {table.status === 'Cleaning' && (
        <Sparkles size={13} className="absolute left-2.5 top-2.5 text-[#a28731]" />
      )}

      {/* Geometric Shape Container */}
      <div
        className={`relative mb-1.5 grid place-items-center border-2 transition-transform group-hover:scale-105 ${
          table.shape === 'round'
            ? 'h-13 w-13 rounded-full'
            : table.shape === 'long'
            ? 'h-11 w-20 rounded-xl'
            : 'h-13 w-13 rounded-xl'
        } ${
          table.status === 'Occupied'
            ? 'border-[#ed7540] bg-[#fff0e8]'
            : table.status === 'Reserved'
            ? 'border-[#7183c2] bg-[#edf1ff]'
            : table.status === 'Cleaning'
            ? 'border-[#b8a04e] bg-[#f8f3dc]'
            : 'border-[#62b98a] bg-[#eaf6ef]'
        }`}
      >
        <span className="text-[11px] font-black text-[#173b35]">{table.name}</span>

        {/* Chair Indicators */}
        <div className="absolute -bottom-1.5 flex gap-1">
          {Array.from({ length: chairCount }).map((_, index) => (
            <span
              key={index}
              className={`h-1.5 w-1.5 rounded-xs border border-white ${style.chair}`}
            />
          ))}
        </div>
      </div>

      {/* Summary Info */}
      <div className="mt-1 min-h-6">
        <p className="flex items-center justify-center gap-1 text-[8px] font-bold text-[#657b75]">
          <Users size={10} />
          {table.guests ? `${table.guests}/${table.seats} guests` : `${table.seats} seats`}
        </p>

        {table.status === 'Occupied' && (
          <p className="mt-0.5 text-[8px] font-black text-[#d65c25]">
            {table.elapsed || 0}m • {money(table.orderTotal || 0)}
          </p>
        )}

        {table.status === 'Reserved' && (
          <p className="mt-0.5 truncate text-[8px] font-extrabold text-[#5368ad]">
            {table.reservation?.time} • {table.reservation?.guest}
          </p>
        )}

        {table.status === 'Cleaning' && (
          <p className="mt-0.5 text-[8px] font-extrabold text-[#8b742a]">Sanitizing</p>
        )}
      </div>
    </button>
  )
}

function StatusBadge({ status }: { status: TableStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[8px] font-extrabold ${statusStyle[status].badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${statusStyle[status].dot}`} />
      {status}
    </span>
  )
}

function EmptyTablesState() {
  return (
    <div className="grid min-h-48 place-items-center p-8 text-center">
      <div>
        <Search className="mx-auto text-[#9caaa6]" size={24} />
        <p className="mt-3 text-xs font-extrabold text-[#173b35]">No Matching Tables</p>
        <p className="mt-1 text-[9px] text-[#8a9b97]">Try selecting another floor area or clearing your search.</p>
      </div>
    </div>
  )
}

/**
 * Slide-out Drawer for Table Seating, Billing & Sanitation
 */
function TableDetailsDrawer({
  table,
  order,
  onClose,
  onSeat,
  onUpdate,
  onReady,
  onReserve,
  onOpenPOS,
  onDelete,
  notify
}: {
  table: RestaurantTable
  order?: KitchenOrder
  onClose: () => void
  onSeat: (table: RestaurantTable, guests: number) => void
  onUpdate: (id: number, changes: Partial<RestaurantTable>) => void
  onReady: (table: RestaurantTable) => void
  onReserve: () => void
  onOpenPOS: (table: string, guests: number) => void
  onDelete: () => void
  notify: (message: string) => void
}) {
  const [guests, setGuests] = useState(table.reservation?.party || Math.min(2, table.seats))
  const [showMenu, setShowMenu] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [editName, setEditName] = useState(table.name)
  const [editSeats, setEditSeats] = useState(table.seats)
  const style = statusStyle[table.status]

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-[#0b1c19]/55 backdrop-blur-sm animate-in fade-in duration-150"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="h-full w-full max-w-[420px] overflow-y-auto bg-[#f6f8f7] shadow-2xl">
        {/* Drawer Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#dfe6e2] bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.12em] text-[#ec6428]">Table Control</p>
            <h2 className="mt-0.5 text-base font-black text-[#173b35]">
              {table.name} <span className="text-xs font-semibold text-[#82958f]">• {table.floor}</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative">
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#536f68] hover:bg-[#e4ece8]"
              >
                <MoreHorizontal size={15} />
              </button>
              {showMenu && (
                <div className="absolute right-0 top-10 w-44 rounded-xl border border-[#dfe6e2] bg-white p-1 text-[9px] font-bold shadow-xl z-20">
                  <button
                    onClick={() => {
                      setShowEdit(true)
                      setShowMenu(false)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[#173b35] hover:bg-[#f3f6f4]"
                  >
                    <Pencil size={12} />
                    Edit Table Settings
                  </button>
                  <button
                    onClick={onDelete}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[#ce5042] hover:bg-[#fff0ed]"
                  >
                    <Trash2 size={12} />
                    Delete Table
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#536f68] hover:bg-[#e4ece8]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Table Badge & Capacity Summary */}
        <div className="p-5 space-y-4">
          <div className="rounded-[20px] border border-[#dfe6e2] bg-white p-4 text-center shadow-xs">
            <div
              className={`mx-auto mb-2 grid h-16 w-16 place-items-center border-[3px] shadow-xs ${
                table.shape === 'round' ? 'rounded-full' : 'rounded-2xl'
              } ${style.card}`}
            >
              <span className="text-lg font-black text-[#173b35]">{table.name}</span>
            </div>
            <StatusBadge status={table.status} />
            <p className="mt-2 flex items-center justify-center gap-1.5 text-[9px] font-semibold text-[#6b817b]">
              <Users size={12} />
              {table.seats} seats capacity • {table.floor}
            </p>
          </div>

          {/* Action Condition: Available */}
          {table.status === 'Available' && (
            <section className="rounded-[20px] border border-[#dfe6e2] bg-white p-4 shadow-xs">
              <h3 className="text-xs font-extrabold text-[#173b35]">Seat Walk-In Party</h3>
              <p className="mt-0.5 text-[8px] text-[#879994]">Select party size to initialize a dining ticket.</p>

              <div className="my-3.5 flex items-center justify-between rounded-xl bg-[#f3f6f4] p-2">
                <button
                  onClick={() => setGuests(Math.max(1, guests - 1))}
                  className="grid h-8 w-8 place-items-center rounded-lg bg-white text-base font-black text-[#173b35] shadow-xs hover:bg-[#fafcfb]"
                >
                  −
                </button>
                <div className="text-center">
                  <p className="text-2xl font-black text-[#173b35]">{guests}</p>
                  <p className="text-[7px] font-bold uppercase tracking-wider text-[#8a9b97]">Guests</p>
                </div>
                <button
                  onClick={() => setGuests(Math.min(table.seats + 4, guests + 1))}
                  className="grid h-8 w-8 place-items-center rounded-lg bg-[#173b35] text-base font-black text-white shadow-xs hover:bg-[#204e46]"
                >
                  +
                </button>
              </div>

              <button
                onClick={() => onSeat(table, guests)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f36b2b] py-3 text-[10px] font-extrabold text-white shadow-xs transition hover:bg-[#e0591b]"
              >
                <UtensilsCrossed size={14} />
                Seat Guests & Open Table
              </button>

              <button
                onClick={onReserve}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#dfe6e2] bg-white py-2.5 text-[9px] font-bold text-[#587069] hover:bg-[#f6f9f7]"
              >
                <CalendarDays size={13} />
                Book Table for Later
              </button>
            </section>
          )}

          {/* Action Condition: Occupied */}
          {table.status === 'Occupied' && (
            <div className="space-y-3">
              <section className="rounded-[20px] border border-[#dfe6e2] bg-white p-4 shadow-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <InfoItem
                    label="Seated Guests"
                    value={`${table.guests || 1} of ${table.seats}`}
                    icon={<Users size={12} />}
                  />
                  <InfoItem
                    label="Server / Staff"
                    value={table.server || 'Unassigned'}
                    icon={<Coffee size={12} />}
                  />
                  <InfoItem
                    label="Seated Time"
                    value={table.seatedAt || '—'}
                    icon={<Clock3 size={12} />}
                  />
                  <InfoItem
                    label="Kitchen Status"
                    value={order ? (order.servedAt ? 'Served' : order.status) : 'No Order'}
                    icon={<Clock3 size={12} />}
                  />
                </div>
              </section>

              {/* Active Bill Card */}
              <section className="rounded-[20px] border border-[#f1d2c4] bg-[#fffaf7] p-4 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#d96a37]">
                      {order ? 'Active Dining Bill' : 'Table Seated (Empty Bill)'}
                    </p>
                    <p className="mt-0.5 text-xs font-black text-[#173b35]">
                      {order ? `KOT ${order.id}` : table.name}
                    </p>
                  </div>
                  <p className="text-base font-black text-[#d65c25]">{money(order?.total || 0)}</p>
                </div>

                <button
                  onClick={() => {
                    onOpenPOS(table.name, table.guests || 1)
                    onClose()
                  }}
                  className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#173b35] py-2.5 text-[10px] font-extrabold text-white shadow-xs transition hover:bg-[#204e46]"
                >
                  <ReceiptText size={14} />
                  {order ? 'Open in POS Terminal' : 'Take Order in POS'}
                </button>
              </section>

              {/* Quick Sanitize Transition */}
              <button
                onClick={() => {
                  onUpdate(table.id, {
                    status: 'Cleaning',
                    guests: undefined,
                    server: undefined,
                    seatedAt: undefined,
                    elapsed: undefined,
                    orderTotal: undefined,
                    orderId: undefined
                  })
                  notify(`${table.name} sent for post-dining sanitation`)
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e7c9bd] bg-white py-2.5 text-[9px] font-bold text-[#c65a30] hover:bg-[#fff5f2]"
              >
                <Sparkles size={12} />
                Send Table for Cleaning
              </button>
            </div>
          )}

          {/* Action Condition: Reserved */}
          {table.status === 'Reserved' && (
            <section className="rounded-[20px] border border-[#d9dff2] bg-white p-4 shadow-xs">
              <p className="text-[8px] font-bold uppercase tracking-wider text-[#5c70b2]">Confirmed Booking</p>
              <h3 className="mt-1 text-sm font-black text-[#173b35]">{table.reservation?.guest}</h3>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <InfoItem
                  label="Arrival Time"
                  value={table.reservation?.time || '—'}
                  icon={<Clock3 size={12} />}
                />
                <InfoItem
                  label="Party Size"
                  value={`${table.reservation?.party} guests`}
                  icon={<Users size={12} />}
                />
              </div>

              {table.reservation?.phone && (
                <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#f3f5fc] p-2.5 text-[9px] font-bold text-[#5f73af]">
                  <Phone size={12} />
                  {table.reservation.phone}
                </div>
              )}

              <button
                onClick={() => onSeat(table, table.reservation?.party || 2)}
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#6579bf] py-2.5 text-[10px] font-extrabold text-white shadow-xs transition hover:bg-[#5265a8]"
              >
                <Check size={14} />
                Mark Arrived & Seat Party
              </button>

              <button
                onClick={() => {
                  onUpdate(table.id, { status: 'Available', reservation: undefined })
                  notify(`Reservation at ${table.name} cancelled`)
                }}
                className="mt-2 w-full rounded-xl border border-[#dfe6e2] bg-white py-2.5 text-[9px] font-bold text-[#667c76] hover:bg-[#f8faf9]"
              >
                Cancel Reservation
              </button>
            </section>
          )}

          {/* Action Condition: Cleaning */}
          {table.status === 'Cleaning' && (
            <section className="rounded-[20px] border border-[#e5dec0] bg-white p-5 text-center shadow-xs">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f8f3dc] text-[#9b8230]">
                <Sparkles size={20} />
              </span>
              <h3 className="mt-2.5 text-xs font-black text-[#173b35]">Table is Being Sanitized</h3>
              <p className="mx-auto mt-1 max-w-56 text-[9px] leading-4 text-[#7b8d87]">
                Clear glasses, sanitize table surface, and replace settings.
              </p>

              <button
                onClick={() => onReady(table)}
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#173b35] py-2.5 text-[10px] font-extrabold text-white shadow-xs transition hover:bg-[#204e46]"
              >
                <Check size={14} />
                Mark Clean & Available
              </button>
            </section>
          )}

          {/* Inline Edit Form */}
          {showEdit && (
            <div className="rounded-[20px] border border-[#dfe6e2] bg-white p-4 shadow-xs space-y-3">
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#ec6428]">Edit Table Details</p>
              <Field label="Table Display Name" value={editName} onChange={setEditName} />
              <div>
                <span className="mb-1 block text-[9px] font-bold text-[#657b75]">Seat Capacity</span>
                <input
                  type="number"
                  min="1"
                  max="24"
                  value={editSeats}
                  onChange={e => setEditSeats(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#dfe6e2] px-3 py-2 text-xs font-bold text-[#173b35] outline-none"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowEdit(false)}
                  className="flex-1 rounded-xl border border-[#dfe6e2] py-2 text-[9px] font-bold text-[#657b75]"
                >
                  Cancel
                </button>
                <button
                  disabled={!editName.trim()}
                  onClick={() => {
                    onUpdate(table.id, { name: editName.trim(), seats: editSeats })
                    setShowEdit(false)
                    notify('Table updated successfully')
                  }}
                  className="flex-1 rounded-xl bg-[#173b35] py-2 text-[9px] font-bold text-white disabled:opacity-40"
                >
                  Save
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function InfoItem({
  label,
  value,
  icon
}: {
  label: string
  value: string
  icon: React.ReactNode
}) {
  return (
    <div className="rounded-xl bg-[#f3f6f4] p-2.5">
      <span className="flex items-center gap-1.5 text-[7px] font-bold text-[#839590]">
        {icon}
        {label}
      </span>
      <b className="mt-1 block text-[9px] font-black text-[#173b35]">{value}</b>
    </div>
  )
}

/**
 * Add Table Modal
 */
function AddTableModal({
  tables,
  onClose,
  onSave
}: {
  tables: RestaurantTable[]
  onClose: () => void
  onSave: (table: Omit<RestaurantTable, 'id'>) => void
}) {
  const [name, setName] = useState(`T${String(tables.length + 1).padStart(2, '0')}`)
  const [floor, setFloor] = useState<Floor>('Main Hall')
  const [seats, setSeats] = useState(4)
  const [shape, setShape] = useState<RestaurantTable['shape']>('square')

  return (
    <ModalShell title="Add New Table" eyebrow="Floor Plan Editor" onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Table Code / Name" value={name} onChange={setName} />

        <label>
          <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Dining Area</span>
          <select
            value={floor}
            onChange={e => setFloor(e.target.value as Floor)}
            className="w-full rounded-xl border border-[#dfe6e2] bg-white px-3 py-2.5 text-xs font-bold text-[#173b35] outline-none"
          >
            <option value="Main Hall">Main Hall</option>
            <option value="Patio">Patio</option>
            <option value="Upper Floor">Upper Floor</option>
          </select>
        </label>

        <label>
          <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Capacity (Seats)</span>
          <input
            type="number"
            min="1"
            max="24"
            value={seats}
            onChange={e => setSeats(Number(e.target.value))}
            className="w-full rounded-xl border border-[#dfe6e2] px-3 py-2 text-xs font-bold text-[#173b35] outline-none"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Physical Geometry</span>
          <select
            value={shape}
            onChange={e => setShape(e.target.value as RestaurantTable['shape'])}
            className="w-full rounded-xl border border-[#dfe6e2] bg-white px-3 py-2.5 text-xs font-bold text-[#173b35] outline-none"
          >
            <option value="round">Round Table</option>
            <option value="square">Square Table</option>
            <option value="long">Long Banquet / Booth</option>
          </select>
        </label>
      </div>

      <button
        disabled={!name.trim() || seats < 1}
        onClick={() => onSave({ name: name.trim(), floor, seats, shape, status: 'Available' })}
        className="mt-5 w-full rounded-xl bg-[#f36b2b] py-3 text-[10px] font-extrabold text-white shadow-xs hover:bg-[#e0591b] disabled:opacity-40"
      >
        Add Table to Dining Layout
      </button>
    </ModalShell>
  )
}

/**
 * Reservation Booking Modal
 */
function ReservationModal({
  tables,
  onClose,
  onSave
}: {
  tables: RestaurantTable[]
  onClose: () => void
  onSave: (reservation: Omit<Reservation, 'id' | 'status'>) => void
}) {
  const availableTables = tables.filter(t => t.status === 'Available' || t.status === 'Reserved')
  const [guest, setGuest] = useState('')
  const [phone, setPhone] = useState('')
  const [time, setTime] = useState('1:30 PM')
  const [party, setParty] = useState(2)
  const [tableId, setTableId] = useState(availableTables[0]?.id || tables[0]?.id || 1)

  return (
    <ModalShell title="New Guest Reservation" eyebrow="Table Booking" onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Guest Full Name" value={guest} onChange={setGuest} wide />
        <Field label="Contact Phone" value={phone} onChange={setPhone} />
        <Field label="Arrival Time (e.g. 1:30 PM)" value={time} onChange={setTime} />

        <label>
          <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Party Size</span>
          <input
            type="number"
            min="1"
            max="24"
            value={party}
            onChange={e => setParty(Number(e.target.value))}
            className="w-full rounded-xl border border-[#dfe6e2] px-3 py-2 text-xs font-bold text-[#173b35] outline-none"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Assign Table</span>
          <select
            value={tableId}
            onChange={e => setTableId(Number(e.target.value))}
            className="w-full rounded-xl border border-[#dfe6e2] bg-white px-3 py-2.5 text-xs font-bold text-[#173b35] outline-none"
          >
            {tables.map(t => (
              <option key={t.id} value={t.id}>
                {t.name} • {t.floor} ({t.seats} seats)
              </option>
            ))}
          </select>
        </label>
      </div>

      <button
        disabled={!guest.trim() || !phone.trim()}
        onClick={() => onSave({ guest: guest.trim(), phone: phone.trim(), time, party, tableId })}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#6579bf] py-3 text-[10px] font-extrabold text-white shadow-xs hover:bg-[#5265a8] disabled:opacity-40"
      >
        <CalendarDays size={14} />
        Confirm Reservation
      </button>
    </ModalShell>
  )
}

function ModalShell({
  title,
  eyebrow,
  onClose,
  children
}: {
  title: string
  eyebrow: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg rounded-[24px] bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.13em] text-[#ec6428]">{eyebrow}</p>
            <h2 className="mt-0.5 text-lg font-black text-[#173b35]">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#536f68] hover:bg-[#e4ece8]"
          >
            <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export default TablesPage