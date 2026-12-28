import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Clock3,
  Coins,
  Edit3,
  History,
  KeyRound,
  LockKeyhole,
  Phone,
  Play,
  Plus,
  Printer,
  ReceiptText,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  WalletCards,
  X
} from 'lucide-react'
import { Field, StatCard } from '../components/UI'
import { makeStaffMember, money } from '../lib/data'
import type { KitchenOrder, StaffMember, StaffRole } from '../lib/data'
import { usePhoenixSync } from '../lib/sync'

export type CashMovement = {
  id: number
  type: 'Pay in' | 'Pay out'
  amount: number
  reason: string
  time: string
  staff: string
}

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

interface StaffPageProps {
  shiftOpen: boolean
  setShiftOpen: (open: boolean) => void
  staffName: string
  orders: KitchenOrder[]
  staff: StaffMember[]
  setStaff?: React.Dispatch<React.SetStateAction<StaffMember[]>>
  notify: (message: string) => void
}

const STAFF_ROLES: StaffRole[] = ['Admin', 'Cashier', 'Waiter', 'Kitchen', 'Inventory']

export function StaffPage({
  shiftOpen,
  setShiftOpen,
  staffName,
  orders,
  staff,
  setStaff,
  notify
}: StaffPageProps) {
  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getInvoices, subscribe } = usePhoenixSync()
  const [syncOrders, setSyncOrders] = useState<KitchenOrder[]>([])

  // Refresh paid orders when payments settle / expenses are logged elsewhere.
  useEffect(() => {
    const refresh = () => {
      getInvoices().then(setSyncOrders)
    }
    const unsubPay = subscribe('payment:settled', refresh)
    const unsubExp = subscribe('expense:logged', refresh)
    refresh()
    return () => {
      unsubPay()
      unsubExp()
    }
  }, [subscribe, getInvoices])

  // Prop orders take precedence; sync orders fill gaps (empty on mount → no change).
  const mergedOrders = useMemo(() => {
    const ids = new Set(orders.map(o => o.id))
    return [...orders, ...syncOrders.filter(o => !ids.has(o.id))]
  }, [orders, syncOrders])

  const [activeTab, setActiveTab] = useState<'shifts' | 'roster'>('shifts')

  // Shift & Cash Drawer State
  const [startingFloat, setStartingFloat] = useState(() => Number(localStorage.getItem('phoenix-shift-float')) || 0)
  const [openedTimestamp, setOpenedTimestamp] = useState(() => Number(localStorage.getItem('phoenix-shift-opened-at')) || 0)
  const [movements, setMovements] = useState<CashMovement[]>(() => {
    try {
      const saved = localStorage.getItem('phoenix-live-cash-movements')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [history, setHistory] = useState<ShiftRecord[]>(() => {
    try {
      const saved = localStorage.getItem('phoenix-live-shift-history')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  // Modal State
  const [showOpenModal, setShowOpenModal] = useState(false)
  const [showMovementModal, setShowMovementModal] = useState(false)
  const [showCloseModal, setShowCloseModal] = useState(false)
  const [showStaffModal, setShowStaffModal] = useState(false)
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null)

  // Forms State
  const [movementForm, setMovementForm] = useState({
    type: 'Pay out' as 'Pay in' | 'Pay out',
    amount: '',
    reason: ''
  })
  const [cashCount, setCashCount] = useState('')
  // Live clock for shift-elapsed display (pure, ticking)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const [staffForm, setStaffForm] = useState<{
    name: string
    role: StaffRole
    pin: string
    phone: string
    active: boolean
  }>({
    name: '',
    role: STAFF_ROLES[3],
    pin: '1234',
    phone: '',
    active: true
  })

  // Sync Shift persistence
  useEffect(() => {
    localStorage.setItem('phoenix-live-cash-movements', JSON.stringify(movements))
  }, [movements])

  useEffect(() => {
    localStorage.setItem('phoenix-live-shift-history', JSON.stringify(history))
  }, [history])

  // Shift Financial Calculations
  const shiftOrders = useMemo(() => {
    return mergedOrders.filter(order => {
      const orderTime = order.paidTimestamp || new Date(order.timestamp ?? order.createdAt).getTime()
      return order.paymentStatus === 'Paid' && orderTime >= openedTimestamp && openedTimestamp > 0
    })
  }, [mergedOrders, openedTimestamp])

  const shiftSales = useMemo(() => {
    return shiftOrders.reduce((sum, order) => sum + order.total, 0)
  }, [shiftOrders])

  const cashSales = useMemo(() => {
    return shiftOrders
      .filter(order => order.paymentMethod === 'Cash' || order.paymentMethod === 'Split')
      .reduce((sum, order) => {
        if (order.paymentMethod === 'Split') {
          return sum + (order.total / 2)
        }
        return sum + order.total
      }, 0)
  }, [shiftOrders])

  const cardSales = useMemo(() => {
    return shiftOrders
      .filter(order => order.paymentMethod === 'Card' || order.paymentMethod === 'Split')
      .reduce((sum, order) => {
        if (order.paymentMethod === 'Split') {
          return sum + (order.total / 2)
        }
        return sum + order.total
      }, 0)
  }, [shiftOrders])

  const digitalSales = useMemo(() => {
    return shiftOrders
      .filter(order => order.paymentMethod === 'Online' || order.paymentMethod === 'Digital')
      .reduce((sum, order) => sum + order.total, 0)
  }, [shiftOrders])

  const paidIn = useMemo(() => {
    return movements.filter(item => item.type === 'Pay in').reduce((sum, item) => sum + item.amount, 0)
  }, [movements])

  const paidOut = useMemo(() => {
    return movements.filter(item => item.type === 'Pay out').reduce((sum, item) => sum + item.amount, 0)
  }, [movements])

  const expectedCash = startingFloat + cashSales + paidIn - paidOut
  const countedNum = cashCount ? Number(cashCount) : expectedCash
  const variance = countedNum - expectedCash

  const elapsedMinutes = shiftOpen && openedTimestamp ? Math.max(0, Math.floor((now - openedTimestamp) / 60000)) : 0
  const duration = shiftOpen ? `${Math.floor(elapsedMinutes / 60)}h ${elapsedMinutes % 60}m` : '—'
  const openedAt = openedTimestamp
    ? new Date(openedTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—'

  const activeStaff = useMemo(() => staff.filter(m => m.active), [staff])

  // Payment method distribution
  const paymentMix = useMemo(() => {
    const methods: Array<{ method: string; total: number }> = [
      { method: 'Cash', total: cashSales },
      { method: 'Credit/Debit Card', total: cardSales },
      { method: 'QR & Digital', total: digitalSales }
    ]
    return methods.filter(item => item.total > 0)
  }, [cashSales, cardSales, digitalSales])

  // Staff Performance Ranking
  const staffPerformance = useMemo(() => {
    return staff.map(member => {
      const memberOrders = orders.filter(
        o => o.server === member.name && o.paymentStatus === 'Paid'
      )
      const memberSales = memberOrders.reduce((sum, o) => sum + o.total, 0)
      return {
        ...member,
        orderCount: memberOrders.length,
        totalSales: memberSales
      }
    }).sort((a, b) => b.totalSales - a.totalSales)
  }, [staff, orders])

  // Handlers for Drawer & Shifts
  const handleAddMovement = () => {
    const amount = Number(movementForm.amount)
    if (!amount || amount <= 0 || !movementForm.reason.trim()) {
      return notify('Please provide a valid cash amount and reason')
    }

    const newEntry: CashMovement = {
      id: Date.now(),
      type: movementForm.type,
      amount,
      reason: movementForm.reason.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      staff: staffName
    }

    setMovements(current => [newEntry, ...current])
    setMovementForm({ type: 'Pay out', amount: '', reason: '' })
    setShowMovementModal(false)
    notify(`${movementForm.type} of ${money(amount)} recorded in drawer log`)
  }

  const handleOpenShift = () => {
    const now = Date.now()
    setOpenedTimestamp(now)
    localStorage.setItem('phoenix-shift-opened-at', String(now))
    localStorage.setItem('phoenix-shift-float', String(startingFloat))
    setMovements([])
    setShiftOpen(true)
    setShowOpenModal(false)
    notify(`Register shift opened with ${money(startingFloat)} cash float`)
  }

  const handleCloseShift = () => {
    const now = new Date()
    const shiftId = `SH-${now.getTime().toString().slice(-6)}`
    const counted = Number(cashCount) || expectedCash
    const calcVariance = counted - expectedCash

    const closedRecord: ShiftRecord = {
      id: shiftId,
      opened: openedAt,
      closed: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      staff: staffName,
      sales: shiftSales,
      orders: shiftOrders.length,
      expectedCash,
      countedCash: counted,
      variance: calcVariance,
      status: 'Closed',
      movementsCount: movements.length
    }

    setHistory(current => [closedRecord, ...current])
    setShiftOpen(false)
    setOpenedTimestamp(0)
    localStorage.removeItem('phoenix-shift-opened-at')
    localStorage.removeItem('phoenix-shift-float')
    setShowCloseModal(false)
    setCashCount('')
    notify(`Shift ${shiftId} closed. Variance: ${calcVariance >= 0 ? '+' : ''}${money(calcVariance)}`)
  }

  // Thermal Handover Printing (X-Report / Z-Report)
  const handlePrintShiftReceipt = (isFinalZ = false, record?: ShiftRecord) => {
    const printWindow = window.open('', '_blank', 'width=380,height=600')
    if (!printWindow) {
      notify('Unable to open print preview. Please check popup permissions.')
      return
    }

    const reportTitle = isFinalZ ? 'END OF SHIFT (Z-REPORT)' : 'MID-SHIFT AUDIT (X-REPORT)'
    const shiftCode = record ? record.id : `LIVE-${Date.now().toString().slice(-4)}`
    const pOpened = record ? record.opened : openedAt
    const pClosed = record ? record.closed : (isFinalZ ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'ACTIVE')
    const pSales = record ? record.sales : shiftSales
    const pOrders = record ? record.orders : shiftOrders.length
    const pExpected = record ? record.expectedCash : expectedCash
    const pCounted = record ? record.countedCash : (cashCount ? Number(cashCount) : expectedCash)
    const pVariance = record ? record.variance : variance

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${reportTitle} - ${shiftCode}</title>
          <style>
            @page { margin: 0; size: 80mm auto; }
            body {
              font-family: 'Courier New', Courier, monospace;
              width: 280px;
              margin: 0 auto;
              padding: 12px 6px;
              font-size: 11px;
              line-height: 1.35;
              color: #000;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .bold { font-weight: bold; }
            .divider { border-bottom: 1px dashed #000; margin: 6px 0; }
            .double-divider { border-bottom: 2px solid #000; margin: 8px 0; }
            .row { display: flex; justify-content: space-between; margin: 2px 0; }
            .title { font-size: 14px; font-weight: bold; margin-bottom: 2px; }
            .badge { display: inline-block; padding: 2px 6px; border: 1px solid #000; font-size: 10px; margin-top: 4px; }
          </style>
        </head>
        <body>
          <div class="text-center">
            <div class="title">PHOENIX RESTRO POS</div>
            <div>REGISTER CASH DRAWER AUDIT</div>
            <div class="badge">${reportTitle}</div>
          </div>
          <div class="divider"></div>
          <div class="row"><span>SHIFT ID:</span><span class="bold">${shiftCode}</span></div>
          <div class="row"><span>CASHIER:</span><span class="bold">${staffName}</span></div>
          <div class="row"><span>OPENED:</span><span>${pOpened}</span></div>
          <div class="row"><span>CLOSED:</span><span>${pClosed}</span></div>
          <div class="double-divider"></div>
          
          <div class="bold">SALES SUMMARY</div>
          <div class="row"><span>Total Revenue:</span><span class="bold">${money(pSales)}</span></div>
          <div class="row"><span>Paid Orders:</span><span>${pOrders}</span></div>
          <div class="row"><span>Avg Ticket:</span><span>${pOrders ? money(pSales / pOrders) : money(0)}</span></div>
          <div class="divider"></div>

          <div class="bold">DRAWER RECONCILIATION</div>
          <div class="row"><span>Starting Float:</span><span>${money(startingFloat)}</span></div>
          <div class="row"><span>+ Cash Sales:</span><span>${money(cashSales)}</span></div>
          <div class="row"><span>+ Paid In:</span><span>${money(paidIn)}</span></div>
          <div class="row"><span>- Paid Out:</span><span>${money(paidOut)}</span></div>
          <div class="row bold"><span>Expected Drawer:</span><span>${money(pExpected)}</span></div>
          <div class="row bold"><span>Counted Drawer:</span><span>${money(pCounted)}</span></div>
          <div class="row bold"><span>Cash Variance:</span><span>${pVariance >= 0 ? '+' : ''}${money(pVariance)}</span></div>
          <div class="double-divider"></div>

          <div class="bold">NON-CASH TENDERS</div>
          <div class="row"><span>Card Settlements:</span><span>${money(cardSales)}</span></div>
          <div class="row"><span>QR / Online:</span><span>${money(digitalSales)}</span></div>
          <div class="divider"></div>

          <div style="margin-top: 24px;">
            <div style="border-bottom: 1px solid #000; height: 20px;"></div>
            <div class="text-center" style="font-size: 9px; margin-top: 4px;">CASHIER SIGNATURE</div>
          </div>
          <div style="margin-top: 18px;">
            <div style="border-bottom: 1px solid #000; height: 20px;"></div>
            <div class="text-center" style="font-size: 9px; margin-top: 4px;">MANAGER VERIFICATION</div>
          </div>
          <div class="text-center" style="margin-top: 15px; font-size: 8px;">
            Printed at ${new Date().toLocaleString()} • LAN POS Terminal
          </div>
        </body>
      </html>
    `

    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => {
      printWindow.print()
      printWindow.close()
    }, 250)
  }

  // Staff CRUD Handlers
  const handleOpenStaffModal = (member?: StaffMember) => {
    if (member) {
      setEditingStaff(member)
      setStaffForm({
        name: member.name,
        role: member.role,
        pin: member.pin || '1234',
        phone: member.phone || '',
        active: member.active
      })
    } else {
      setEditingStaff(null)
      setStaffForm({
        name: '',
        role: STAFF_ROLES[3],
        pin: '1234',
        phone: '',
        active: true
      })
    }
    setShowStaffModal(true)
  }

  const handleSaveStaff = () => {
    if (!staffForm.name.trim()) {
      return notify('Please provide a staff name')
    }

    if (!setStaff) {
      notify('Staff management is read-only in this session.')
      setShowStaffModal(false)
      return
    }

    if (editingStaff) {
      setStaff(current =>
        current.map(item =>
          item.id === editingStaff.id
            ? {
                ...item,
                name: staffForm.name.trim(),
                role: staffForm.role,
                pin: staffForm.pin.trim() || '1234',
                phone: staffForm.phone.trim(),
                active: staffForm.active
              }
            : item
        )
      )
      notify(`Updated staff details for ${staffForm.name}`)
    } else {
      const newMember = makeStaffMember(Date.now(), staffForm.name.trim(), staffForm.role, {
        pin: staffForm.pin.trim() || '1234',
        phone: staffForm.phone.trim(),
        active: staffForm.active,
      })
      setStaff(current => [...current, newMember])
      notify(`Added ${newMember.name} to staff roster`)
    }

    setShowStaffModal(false)
  }

  const handleDeleteStaff = (id: number | string, name: string) => {
    if (!setStaff) return
    if (staff.length <= 1) {
      return notify('Cannot delete the last remaining staff account.')
    }
    if (confirm(`Remove staff member ${name}? This action cannot be undone.`)) {
      setStaff(current => current.filter(item => item.id !== id))
      notify(`Removed ${name} from staff accounts`)
    }
  }

  const handleToggleStaffActive = (id: number | string) => {
    if (!setStaff) return
    setStaff(current =>
      current.map(item => {
        if (item.id === id) {
          const nextActive = !item.active
          notify(`${item.name} is now ${nextActive ? 'Active' : 'Deactivated'}`)
          return { ...item, active: nextActive }
        }
        return item
      })
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Banner Navigation & Live Shift Status */}
      <div className="flex flex-col justify-between gap-4 rounded-[22px] border border-[#dfe6e2] bg-white p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-4">
          <span
            className={`grid h-12 w-12 place-items-center rounded-2xl ${
              shiftOpen ? 'bg-[#e8f6ed] text-[#28845a]' : 'bg-[#fff0ed] text-[#d45243]'
            }`}
          >
            {shiftOpen ? <Play size={20} fill="currentColor" /> : <LockKeyhole size={20} />}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black">
                {shiftOpen ? 'Current Register Shift is Open' : 'Register Shift is Closed'}
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[8px] font-black uppercase tracking-wider ${
                  shiftOpen ? 'bg-[#e8f6ed] text-[#28845a]' : 'bg-[#fff0ed] text-[#d45243]'
                }`}
              >
                {shiftOpen ? 'LIVE REGISTER' : 'CLOSED'}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-[#7e918c]">
              {shiftOpen
                ? `Logged as ${staffName} • Started at ${openedAt} (${duration})`
                : 'Open a shift to unlock order settlement, cash drawer movements, and cashier logging.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-view switch */}
          <div className="flex rounded-xl bg-[#f0f4f2] p-1 text-[9px] font-bold text-[#5c726b]">
            <button
              onClick={() => setActiveTab('shifts')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 transition-all ${
                activeTab === 'shifts' ? 'bg-white text-[#173b35] shadow-sm' : 'hover:text-[#173b35]'
              }`}
            >
              <Coins size={13} />
              Cash Drawer & Shifts
            </button>
            <button
              onClick={() => setActiveTab('roster')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 transition-all ${
                activeTab === 'roster' ? 'bg-white text-[#173b35] shadow-sm' : 'hover:text-[#173b35]'
              }`}
            >
              <Users size={13} />
              Team & Permissions ({staff.length})
            </button>
          </div>

          {shiftOpen && (
            <>
              <button
                onClick={() => handlePrintShiftReceipt(false)}
                title="Print Mid-Shift X-Report Receipt"
                className="flex items-center gap-1.5 rounded-xl border border-[#dce5e1] px-3.5 py-2.5 text-[9px] font-extrabold text-[#536f68] hover:bg-[#f6f9f7]"
              >
                <Printer size={13} />
                X-Report
              </button>
              <button
                onClick={() => setShowMovementModal(true)}
                className="flex items-center gap-1.5 rounded-xl border border-[#dce5e1] px-3.5 py-2.5 text-[9px] font-extrabold text-[#536f68] hover:bg-[#f6f9f7]"
              >
                <Coins size={13} />
                Pay In / Out
              </button>
            </>
          )}

          <button
            onClick={() => (shiftOpen ? setShowCloseModal(true) : setShowOpenModal(true))}
            className={`flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[9px] font-extrabold text-white shadow-sm transition-all ${
              shiftOpen ? 'bg-[#d85b3e] hover:bg-[#c44f34]' : 'bg-[#173b35] hover:bg-[#204e46]'
            }`}
          >
            {shiftOpen ? <LockKeyhole size={13} /> : <Play size={13} />}
            {shiftOpen ? 'Close Shift (Z-Report)' : 'Open Shift Float'}
          </button>
        </div>
      </div>

      {activeTab === 'shifts' ? (
        <>
          {/* Key Metric Stat Cards */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Clock3}
              label="Shift Duration"
              value={duration}
              meta={`Started at ${openedAt}`}
              tone="blue"
            />
            <StatCard
              icon={ReceiptText}
              label="Shift Sales"
              value={shiftOpen ? money(shiftSales) : money(0)}
              meta={`${shiftOrders.length} completed orders`}
              tone="green"
            />
            <StatCard
              icon={Banknote}
              label="Expected Cash"
              value={shiftOpen ? money(expectedCash) : money(0)}
              meta={`Opening Float ${money(startingFloat)}`}
              tone="orange"
            />
            <StatCard
              icon={Users}
              label="Active Roster"
              value={shiftOpen ? String(activeStaff.length) : '0'}
              meta="Authenticated POS users"
              tone="red"
            />
          </div>

          {/* Main Shift Split View */}
          <div className="grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
            {/* Cash Movement Drawer Log */}
            <section className="overflow-hidden rounded-[22px] border border-[#dfe6e2] bg-white">
              <div className="flex items-center justify-between border-b border-[#edf1ef] p-5">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#ec6428]">Cash Drawer</p>
                  <h2 className="mt-1 text-sm font-black">Movement & Petty Cash Log</h2>
                </div>
                {shiftOpen && (
                  <button
                    onClick={() => setShowMovementModal(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-[#f1f5f3] px-3 py-2 text-[8px] font-bold text-[#536f68] hover:bg-[#e4ece8]"
                  >
                    <Plus size={12} />
                    New Movement
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[580px] text-left">
                  <thead>
                    <tr className="bg-[#f8faf9] text-[8px] font-bold uppercase tracking-wider text-[#81948f]">
                      <th className="px-5 py-3">Time</th>
                      <th>Type</th>
                      <th>Reason / Note</th>
                      <th>Staff</th>
                      <th className="pr-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map(item => (
                      <tr key={item.id} className="border-t border-[#edf1ef] text-[9px] hover:bg-[#fbfcfb]">
                        <td className="px-5 py-4 font-semibold text-[#758983]">{item.time}</td>
                        <td>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-bold ${
                              item.type === 'Pay in'
                                ? 'bg-[#e8f6ed] text-[#28845a]'
                                : 'bg-[#fff0ed] text-[#d45243]'
                            }`}
                          >
                            {item.type === 'Pay in' ? <ArrowDownLeft size={10} /> : <ArrowUpRight size={10} />}
                            {item.type}
                          </span>
                        </td>
                        <td className="font-bold text-[#173b35]">{item.reason}</td>
                        <td className="text-[#657b75]">{item.staff}</td>
                        <td
                          className={`pr-5 text-right font-black ${
                            item.type === 'Pay in' ? 'text-[#28845a]' : 'text-[#d45243]'
                          }`}
                        >
                          {item.type === 'Pay in' ? '+' : '−'}
                          {money(item.amount)}
                        </td>
                      </tr>
                    ))}
                    {!movements.length && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[10px] text-[#81948f]">
                          No manual drawer cash movements logged for this shift.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-3 gap-px border-t border-[#e7ece9] bg-[#e7ece9] text-center">
                <div className="bg-white p-4">
                  <p className="text-[8px] font-bold text-[#81948f]">STARTING FLOAT</p>
                  <b className="mt-1 block text-xs font-black text-[#173b35]">{money(startingFloat)}</b>
                </div>
                <div className="bg-white p-4">
                  <p className="text-[8px] font-bold text-[#81948f]">TOTAL PAID IN</p>
                  <b className="mt-1 block text-xs font-black text-[#28845a]">+{money(paidIn)}</b>
                </div>
                <div className="bg-white p-4">
                  <p className="text-[8px] font-bold text-[#81948f]">TOTAL PAID OUT</p>
                  <b className="mt-1 block text-xs font-black text-[#d45243]">−{money(paidOut)}</b>
                </div>
              </div>
            </section>

            {/* Right Column: Active Staff + Tender Mix */}
            <div className="space-y-5">
              {/* Payment Mix Breakdown */}
              <section className="rounded-[22px] bg-[#173b35] p-5 text-white">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#f3956b]">Tender Audit</p>
                    <h2 className="mt-1 text-sm font-black">Shift Payment Mix</h2>
                  </div>
                  <WalletCards size={18} className="text-white/40" />
                </div>

                <div className="mt-4 space-y-3">
                  {paymentMix.map(item => (
                    <div key={item.method}>
                      <div className="mb-1 flex justify-between text-[8px] font-bold">
                        <span>{item.method}</span>
                        <span>{money(item.total)}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#f36b2b]"
                          style={{ width: `${shiftSales ? (item.total / shiftSales) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  {!paymentMix.length && (
                    <p className="py-4 text-center text-[9px] text-white/50">
                      No payments processed in current shift.
                    </p>
                  )}
                </div>
              </section>

              {/* On-Duty Staff Quick View */}
              <section className="rounded-[22px] border border-[#dfe6e2] bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#667bc2]">On Duty</p>
                    <h2 className="mt-1 text-sm font-black">Active Team Accounts</h2>
                  </div>
                  <UserCheck size={16} className="text-[#657b75]" />
                </div>

                <div className="space-y-2">
                  {activeStaff.slice(0, 5).map((member, index) => (
                    <div key={member.id} className="flex items-center gap-3 rounded-xl bg-[#f5f8f6] p-2.5">
                      <span
                        className={`grid h-8 w-8 place-items-center rounded-lg text-[9px] font-black ${
                          index === 0 ? 'bg-[#173b35] text-white' : 'bg-white text-[#61766f] border border-[#dce5e1]'
                        }`}
                      >
                        {member.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                      </span>
                      <div className="flex-1 min-w-0">
                        <b className="block truncate text-[9px] text-[#173b35]">{member.name}</b>
                        <span className="block text-[7px] font-semibold text-[#81948f]">{member.role}</span>
                      </div>
                      <span className="h-2 w-2 rounded-full bg-[#43b779]" title="Active" />
                    </div>
                  ))}
                  {!activeStaff.length && (
                    <p className="py-3 text-center text-[9px] text-[#81948f]">No active staff.</p>
                  )}
                </div>
              </section>
            </div>
          </div>

          {/* Historical Shifts Section */}
          <section className="overflow-hidden rounded-[22px] border border-[#dfe6e2] bg-white">
            <div className="flex items-center justify-between border-b border-[#edf1ef] p-5">
              <div className="flex items-center gap-2">
                <History size={16} className="text-[#ec6428]" />
                <div>
                  <h2 className="text-sm font-black">Historical Shift Closings (Z-Readings)</h2>
                  <p className="text-[9px] text-[#81948f]">Reconciled cash register records and discrepancies</p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="bg-[#f8faf9] text-[8px] font-bold uppercase tracking-wider text-[#81948f]">
                    <th className="px-5 py-3">Shift ID</th>
                    <th>Staff</th>
                    <th>Opened / Closed</th>
                    <th>Orders</th>
                    <th>Sales</th>
                    <th>Expected</th>
                    <th>Counted</th>
                    <th>Variance</th>
                    <th className="pr-5 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(item => (
                    <tr key={item.id} className="border-t border-[#edf1ef] text-[9px] hover:bg-[#fbfcfb]">
                      <td className="px-5 py-4 font-black text-[#173b35]">{item.id}</td>
                      <td className="font-semibold text-[#445b55]">{item.staff}</td>
                      <td className="text-[#667c76]">
                        {item.opened} — {item.closed}
                      </td>
                      <td>{item.orders}</td>
                      <td className="font-black text-[#173b35]">{money(item.sales)}</td>
                      <td>{money(item.expectedCash)}</td>
                      <td>{money(item.countedCash)}</td>
                      <td
                        className={`font-black ${
                          item.variance === 0
                            ? 'text-[#28845a]'
                            : item.variance > 0
                            ? 'text-[#5770b3]'
                            : 'text-[#d45243]'
                        }`}
                      >
                        {item.variance > 0 ? '+' : ''}
                        {money(item.variance)}
                      </td>
                      <td className="pr-5 text-right">
                        <button
                          onClick={() => handlePrintShiftReceipt(true, item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#f0f4f2] px-2.5 py-1 text-[8px] font-bold text-[#173b35] hover:bg-[#e2eae6]"
                        >
                          <Printer size={10} />
                          Z-Slip
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!history.length && (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[10px] text-[#81948f]">
                        No closed shift records found. Shifts will appear here upon reconciliation.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        /* Team & Permissions View */
        <div className="space-y-5">
          <div className="flex items-center justify-between rounded-[22px] border border-[#dfe6e2] bg-white p-5">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#667bc2]">Staff Roster</p>
              <h2 className="mt-1 text-sm font-black">Team Members & Role Access</h2>
              <p className="text-[9px] text-[#7e918c]">Manage employee roles, quick login PINs, and shift assignments</p>
            </div>
            <button
              onClick={() => handleOpenStaffModal()}
              className="flex items-center gap-1.5 rounded-xl bg-[#173b35] px-4 py-2.5 text-[9px] font-extrabold text-white shadow-sm hover:bg-[#204e46]"
            >
              <UserPlus size={13} />
              Add Staff Member
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {staffPerformance.map(member => (
              <div
                key={member.id}
                className="relative flex flex-col justify-between rounded-[22px] border border-[#dfe6e2] bg-white p-5 shadow-sm transition-all hover:border-[#b8ccc4]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#173b35] text-xs font-black text-white">
                        {member.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                      </div>
                      <div>
                        <h3 className="text-xs font-black text-[#173b35]">{member.name}</h3>
                        <span className="inline-flex items-center gap-1 text-[8px] font-bold text-[#ec6428]">
                          <Shield size={10} />
                          {member.role}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[7px] font-black uppercase ${
                        member.active ? 'bg-[#e8f6ed] text-[#28845a]' : 'bg-[#fff0ed] text-[#d45243]'
                      }`}
                    >
                      {member.active ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#f8faf9] p-3 text-[9px]">
                    <div>
                      <p className="text-[7px] font-bold text-[#81948f]">ORDERS BILLED</p>
                      <b className="mt-0.5 block text-xs font-black text-[#173b35]">{member.orderCount}</b>
                    </div>
                    <div>
                      <p className="text-[7px] font-bold text-[#81948f]">TOTAL SALES</p>
                      <b className="mt-0.5 block text-xs font-black text-[#28845a]">{money(member.totalSales)}</b>
                    </div>
                  </div>

                  {member.phone && (
                    <div className="mt-3 flex items-center gap-1.5 text-[8px] font-semibold text-[#6a807a]">
                      <Phone size={10} />
                      {member.phone}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#edf1ef] pt-3">
                  <div className="flex items-center gap-1 text-[8px] font-bold text-[#81948f]">
                    <KeyRound size={11} />
                    PIN: {member.pin ? '••••' : '1234'}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleToggleStaffActive(member.id)}
                      className={`rounded-lg px-2.5 py-1 text-[8px] font-bold ${
                        member.active
                          ? 'bg-[#fff0ed] text-[#d45243] hover:bg-[#ffe5df]'
                          : 'bg-[#e8f6ed] text-[#28845a] hover:bg-[#d8f0e1]'
                      }`}
                    >
                      {member.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      onClick={() => handleOpenStaffModal(member)}
                      className="rounded-lg bg-[#f0f4f2] p-1.5 text-[#536f68] hover:bg-[#e4ece8]"
                      title="Edit Staff"
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      onClick={() => handleDeleteStaff(member.id, member.name)}
                      className="rounded-lg bg-[#fff0ed] p-1.5 text-[#d45243] hover:bg-[#ffe2dc]"
                      title="Delete Staff"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Open Shift Modal */}
      {showOpenModal && (
        <ShiftModal title="Open Register Shift" onClose={() => setShowOpenModal(false)}>
          <p className="mb-4 text-[9px] leading-4 text-[#718680]">
            Count and verify the starting currency placed in the cash drawer before accepting orders.
          </p>
          <label>
            <span className="mb-1.5 block text-[9px] font-bold text-[#60766f]">Starting Cash Float</span>
            <div className="flex items-center rounded-xl border border-[#dce5e1] px-3">
              <Banknote size={15} className="text-[#81948f]" />
              <input
                type="number"
                min="0"
                step="0.01"
                value={startingFloat || ''}
                onChange={event => setStartingFloat(Number(event.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-3 text-sm font-black text-[#173b35] outline-none"
              />
            </div>
          </label>
          <button
            onClick={handleOpenShift}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#173b35] py-3 text-[10px] font-extrabold text-white hover:bg-[#204e46]"
          >
            <Play size={14} />
            Confirm & Open Shift
          </button>
        </ShiftModal>
      )}

      {/* Record Movement Modal */}
      {showMovementModal && (
        <ShiftModal title="Record Cash Movement" onClose={() => setShowMovementModal(false)}>
          <div className="mb-4 grid grid-cols-2 gap-2">
            {(['Pay in', 'Pay out'] as const).map(type => (
              <button
                key={type}
                onClick={() => setMovementForm(current => ({ ...current, type }))}
                className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-[9px] font-extrabold transition-all ${
                  movementForm.type === type
                    ? type === 'Pay in'
                      ? 'border-[#45ad76] bg-[#eef8f2] text-[#28845a]'
                      : 'border-[#e1785e] bg-[#fff1ed] text-[#d45243]'
                    : 'border-[#dce5e1] text-[#7a8d87] hover:bg-[#f6f9f7]'
                }`}
              >
                {type === 'Pay in' ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
                {type}
              </button>
            ))}
          </div>
          <Field
            label="Amount"
            type="number"
            value={movementForm.amount}
            onChange={amount => setMovementForm(current => ({ ...current, amount }))}
          />
          <div className="mt-3">
            <Field
              label="Reason / Description (e.g. Petty cash, Ice delivery, Change)"
              value={movementForm.reason}
              onChange={reason => setMovementForm(current => ({ ...current, reason }))}
            />
          </div>
          <button
            onClick={handleAddMovement}
            className="mt-5 w-full rounded-xl bg-[#173b35] py-3 text-[10px] font-extrabold text-white hover:bg-[#204e46]"
          >
            Save Cash Movement
          </button>
        </ShiftModal>
      )}

      {/* Close Shift Modal */}
      {showCloseModal && (
        <ShiftModal title="Close & Reconcile Shift (Z-Report)" onClose={() => setShowCloseModal(false)}>
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-[#f3f6f4] p-3 text-[9px]">
            <div>
              <p className="text-[#81948f]">Expected Cash</p>
              <b className="mt-1 block text-sm font-black text-[#173b35]">{money(expectedCash)}</b>
            </div>
            <div>
              <p className="text-[#81948f]">Shift Orders</p>
              <b className="mt-1 block text-sm font-black text-[#173b35]">{shiftOrders.length}</b>
            </div>
          </div>
          <Field
            label="Counted Drawer Cash"
            type="number"
            value={cashCount}
            onChange={setCashCount}
          />
          {cashCount && (
            <div
              className={`mt-3 flex justify-between rounded-xl p-3 text-[9px] font-bold ${
                Math.abs(variance) < 0.01
                  ? 'bg-[#e8f6ed] text-[#28845a]'
                  : 'bg-[#fff0ed] text-[#d45243]'
              }`}
            >
              <span>Cash Discrepancy / Variance:</span>
              <span>
                {variance > 0 ? '+' : ''}
                {money(variance)}
              </span>
            </div>
          )}
          <button
            disabled={!cashCount}
            onClick={handleCloseShift}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#d85b3e] py-3 text-[10px] font-extrabold text-white hover:bg-[#c44f34] disabled:opacity-40"
          >
            <LockKeyhole size={14} />
            Reconcile & Print Z-Report
          </button>
        </ShiftModal>
      )}

      {/* Add / Edit Staff Modal */}
      {showStaffModal && (
        <ShiftModal
          title={editingStaff ? `Edit Staff: ${editingStaff.name}` : 'Add New Staff Member'}
          onClose={() => setShowStaffModal(false)}
        >
          <div className="space-y-3">
            <Field
              label="Full Name"
              value={staffForm.name}
              onChange={name => setStaffForm(current => ({ ...current, name }))}
            />

            <div>
              <label className="mb-1.5 block text-[9px] font-bold text-[#60766f]">Assigned Role</label>
              <select
                value={staffForm.role}
                onChange={e =>
                  setStaffForm(current => ({ ...current, role: e.target.value as StaffRole }))
                }
                className="w-full rounded-xl border border-[#dce5e1] bg-white px-3 py-2.5 text-xs font-bold text-[#173b35] outline-none"
              >
                {STAFF_ROLES.map(role => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field
                label="4-Digit Security PIN"
                value={staffForm.pin}
                onChange={pin => setStaffForm(current => ({ ...current, pin }))}
              />
              <Field
                label="Contact Phone"
                value={staffForm.phone}
                onChange={phone => setStaffForm(current => ({ ...current, phone }))}
              />
            </div>

            <label className="mt-2 flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={staffForm.active}
                onChange={e => setStaffForm(current => ({ ...current, active: e.target.checked }))}
                className="h-4 w-4 rounded accent-[#173b35]"
              />
              <span className="text-[9px] font-bold text-[#173b35]">Active POS user account</span>
            </label>
          </div>

          <button
            onClick={handleSaveStaff}
            className="mt-5 w-full rounded-xl bg-[#173b35] py-3 text-[10px] font-extrabold text-white hover:bg-[#204e46]"
          >
            {editingStaff ? 'Update Staff Account' : 'Create Staff Account'}
          </button>
        </ShiftModal>
      )}
    </div>
  )
}

function ShiftModal({
  title,
  onClose,
  children
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#ec6428]">Staff & Cash Management</p>
            <h2 className="mt-1 text-lg font-black text-[#173b35]">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full bg-[#f0f4f2] text-[#536f68] hover:bg-[#e2eae6]"
          >
            <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// Backward and forward compatibility re-exports
export { StaffPage as ShiftsPage }
export default StaffPage