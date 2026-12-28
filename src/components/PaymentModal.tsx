// src/components/PaymentModal.tsx
import { useState, useMemo } from 'react'
import {
  Banknote,
  Check,
  CreditCard,
  ReceiptText,
  Smartphone,
  Split,
  UserRound,
  WalletCards,
  X,
  User,
  Phone,
} from 'lucide-react'
import type { KitchenOrder } from '../lib/data'
import { money } from '../lib/data'

export interface InvoiceRecord {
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
  amountTendered: number
  changeAmount: number
  paymentMethod: string
  paymentReference?: string
  status: 'Paid' | 'Refunded' | 'Cancelled'
  items: Array<{
    productId: number
    name: string
    qty: number
    unitPrice: number
    totalPrice: number
    notes?: string
  }>
}

const methods = [
  { name: 'Cash', icon: Banknote, note: 'Cash drawer' },
  { name: 'Card', icon: CreditCard, note: 'Credit / Debit Card' },
  { name: 'Digital', icon: Smartphone, note: 'Easypaisa / JazzCash / QR' },
  { name: 'Split', icon: Split, note: 'Cash + Card Split' },
  { name: 'House Account', icon: UserRound, note: 'Customer Credit' },
]

export function PaymentModal({
  order,
  cashier,
  onClose,
  onConfirm,
}: {
  order: KitchenOrder
  cashier: string
  onClose: () => void
  onConfirm: (order: KitchenOrder) => void
}) {
  const [method, setMethod] = useState(order.paymentMethod || 'Cash')
  const [tendered, setTendered] = useState(String(Math.ceil(order.total)))
  const [reference, setReference] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [splitCash, setSplitCash] = useState(String(Math.round(order.total / 2)))

  const cashAmount = method === 'Split' ? Number(splitCash || 0) : method === 'Cash' ? Number(tendered || 0) : 0
  const secondAmount = Math.max(0, order.total - cashAmount)
  const change = Math.max(0, Number(tendered || 0) - order.total)

  // Validation
  const valid = useMemo(() => {
    if (method === 'Cash') return Number(tendered) >= order.total
    if (method === 'Split') return cashAmount > 0 && cashAmount < order.total
    if (method === 'House Account') return Boolean(reference.trim() || customerName.trim())
    return true
  }, [method, tendered, order.total, cashAmount, reference, customerName])

  // Suggested Cash Pills
  const cashSuggestions = useMemo(() => {
    const total = Math.ceil(order.total)
    const suggestions = [total]
    const roundUp50 = Math.ceil(total / 50) * 50
    const roundUp100 = Math.ceil(total / 100) * 100
    const roundUp500 = Math.ceil(total / 500) * 500
    const roundUp1000 = Math.ceil(total / 1000) * 1000

    if (roundUp50 > total) suggestions.push(roundUp50)
    if (roundUp100 > total && !suggestions.includes(roundUp100)) suggestions.push(roundUp100)
    if (roundUp500 > total && !suggestions.includes(roundUp500)) suggestions.push(roundUp500)
    if (roundUp1000 > total && !suggestions.includes(roundUp1000)) suggestions.push(roundUp1000)

    return suggestions
  }, [order.total])

  // Complete Payment and Generate Invoice
  const handleComplete = () => {
    const now = Date.now()
    const paidTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const paidDate = new Date().toLocaleDateString()

    const completedOrder: KitchenOrder = {
      ...order,
      paymentMethod: method,
      paymentReference: reference,
      amountTendered: method === 'Cash' ? Number(tendered) : order.total,
      change,
      paidAt: paidTime as any,
      paidTimestamp: now,
      paymentStatus: 'Paid',
      status: 'Served',
      cashier,
    }

    // 1. Create Immutable Invoice Record
    try {
      const existingRaw = localStorage.getItem('phoenix_invoices') || localStorage.getItem('phoenix-invoices') || '[]'
      const existingInvoices: InvoiceRecord[] = JSON.parse(existingRaw)
      const seq = existingInvoices.length + 1001
      const invoiceNumber = `INV-${new Date().getFullYear().toString().slice(-2)}${String(seq).padStart(4, '0')}`

      const newInvoice: InvoiceRecord = {
        id: invoiceNumber,
        orderId: order.id,
        invoiceNumber,
        createdAt: now,
        date: paidDate,
        time: paidTime,
        table: order.table || 'Pickup',
        source: order.source || (order.table === 'Pickup' ? 'Takeaway' : 'Dine in'),
        cashier,
        customerName: customerName.trim() || (order.table !== 'Pickup' ? `Table ${order.table}` : 'Counter Customer'),
        customerPhone: customerPhone.trim(),
        subtotal: order.subtotal,
        taxRate: order.taxRate || 0,
        taxAmount: order.taxAmount || 0,
        discountRate: order.discountRate || 0,
        discountAmount: order.discountAmount || 0,
        total: order.total,
        amountTendered: method === 'Cash' ? Number(tendered) : order.total,
        changeAmount: change,
        paymentMethod: method === 'Split' ? `Split (Cash: ${money(cashAmount)} + Card: ${money(secondAmount)})` : method,
        paymentReference: reference,
        status: 'Paid',
        items: (order.items || []).map(item => ({
          productId: item.productId,
          name: item.name,
          qty: item.qty,
          unitPrice: item.unitPrice,
          totalPrice: item.unitPrice * item.qty,
        })),
      }

      const updatedInvoices = [newInvoice, ...existingInvoices.filter(inv => inv.orderId !== order.id)]
      localStorage.setItem('phoenix_invoices', JSON.stringify(updatedInvoices))
      localStorage.setItem('phoenix-invoices', JSON.stringify(updatedInvoices))

      // 2. Synchronize Orders in Storage
      const ordersRaw = localStorage.getItem('phoenix_orders') || localStorage.getItem('phoenix-live-orders') || '[]'
      const savedOrders: KitchenOrder[] = JSON.parse(ordersRaw)
      const updatedOrders = savedOrders.map(o => (o.id === completedOrder.id ? completedOrder : o))
      localStorage.setItem('phoenix_orders', JSON.stringify(updatedOrders))
      localStorage.setItem('phoenix-live-orders', JSON.stringify(updatedOrders))

      // 3. Broadcast Event for Multi-Tab Sync
      window.dispatchEvent(new CustomEvent('phoenix:database-updated', { detail: { key: 'phoenix_invoices' } }))
    } catch (e) {
      console.error('Invoice persistence error:', e)
    }

    // 4. Pass back to POS shell
    onConfirm(completedOrder)
  }

  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0b1c19]/65 p-4 backdrop-blur-sm animate-fadeIn">
      <div className="max-h-[94vh] w-full max-w-[560px] overflow-y-auto rounded-[26px] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#e8eeeb] p-5 sm:p-6">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="rounded-full bg-[#e8f6ed] px-2.5 py-1 text-[8px] font-black text-[#28845a]">
                READY & SERVED
              </span>
              <span className="text-[9px] font-black text-[#879994]">#{order.id}</span>
            </div>
            <h2 className="text-xl font-black tracking-[-.035em] text-[#142824]">Take Customer Payment</h2>
            <p className="mt-1 text-[10px] text-[#7d918a]">
              {order.table} • Cashier: <b className="text-[#142824]">{cashier}</b>
            </p>
          </div>
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full bg-[#f0f4f2] text-[#61766f] hover:bg-[#e4ece8]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {/* Amount Due Banner */}
          <div className="mb-5 flex items-center justify-between rounded-2xl bg-[#173b35] p-5 text-white shadow-lg shadow-[#173b35]/15">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[.14em] text-white/50">Total Amount Due</p>
              <p className="mt-1 text-3xl font-black tracking-[-.04em]">{money(order.total)}</p>
            </div>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10">
              <WalletCards size={22} />
            </span>
          </div>

          {/* Payment Method Selector */}
          <p className="mb-2.5 text-[10px] font-extrabold text-[#536c65]">Select Payment Method</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {methods.map(item => {
              const Icon = item.icon
              const isSelected = method === item.name
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => {
                    setMethod(item.name)
                    if (item.name === 'Cash') setTendered(String(Math.ceil(order.total)))
                  }}
                  className={`rounded-2xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-[#ec6428] bg-[#fff5f0] shadow-[0_0_0_1px_#ec6428]'
                      : 'border-[#dfe6e2] bg-white hover:border-[#adc0b9]'
                  }`}
                >
                  <Icon size={18} className={isSelected ? 'text-[#ec6428]' : 'text-[#718680]'} />
                  <b className="mt-2 block text-[10px] font-black text-[#173b35]">{item.name}</b>
                  <span className="mt-0.5 block text-[8px] font-medium text-[#879994]">{item.note}</span>
                </button>
              )
            })}
          </div>

          {/* Cash Tender Calculation */}
          {method === 'Cash' && (
            <div className="mt-4 rounded-2xl border border-[#dfe6e2] bg-[#f8faf9] p-4">
              <label>
                <span className="mb-2 block text-[10px] font-extrabold text-[#324b45]">Cash Received from Customer</span>
                <input
                  autoFocus
                  type="number"
                  min={order.total}
                  value={tendered}
                  onChange={e => setTendered(e.target.value)}
                  className="w-full rounded-xl border border-[#d8e1dd] bg-white px-4 py-3 text-xl font-black text-[#173b35] outline-none focus:border-[#ec6428]"
                />
              </label>

              {/* Quick Pills */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {cashSuggestions.map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTendered(String(val))}
                    className={`rounded-xl border px-3 py-2 text-[10px] font-extrabold transition ${
                      Number(tendered) === val
                        ? 'border-[#173b35] bg-[#173b35] text-white'
                        : 'border-[#dce5e1] bg-white text-[#415a54] hover:bg-[#edf2ef]'
                    }`}
                  >
                    {money(val)}
                  </button>
                ))}
              </div>

              {/* Change Calculation */}
              <div className="mt-4 flex items-center justify-between border-t border-dashed border-[#cad5d0] pt-3">
                <span className="text-[11px] font-bold text-[#657b75]">Change Due</span>
                <b className={`text-lg font-black ${change > 0 ? 'text-[#28845a]' : 'text-[#173b35]'}`}>
                  {money(change)}
                </b>
              </div>
            </div>
          )}

          {/* Split Payment Options */}
          {method === 'Split' && (
            <div className="mt-4 rounded-2xl border border-[#dfe6e2] bg-[#f8faf9] p-4">
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="mb-1.5 block text-[9px] font-bold text-[#455d57]">Cash Portion</span>
                  <input
                    type="number"
                    min="0"
                    max={order.total}
                    value={splitCash}
                    onChange={e => setSplitCash(e.target.value)}
                    className="w-full rounded-xl border border-[#dce5e1] bg-white px-3 py-2.5 text-base font-black text-[#173b35] outline-none focus:border-[#ec6428]"
                  />
                </label>
                <div>
                  <span className="mb-1.5 block text-[9px] font-bold text-[#455d57]">Card / Digital Portion</span>
                  <div className="rounded-xl border border-[#dce5e1] bg-white px-3 py-2.5 text-base font-black text-[#ec6428]">
                    {money(secondAmount)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Optional Reference or Customer Details */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[9px] font-bold text-[#60766f]">
                <User size={11} /> Customer Name (Optional)
              </span>
              <input
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="w-full rounded-xl border border-[#dce5e1] px-3 py-2.5 text-[10px] outline-none focus:border-[#ec6428]"
              />
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[9px] font-bold text-[#60766f]">
                <Phone size={11} /> Mobile / WhatsApp (Optional)
              </span>
              <input
                value={customerPhone}
                onChange={e => setCustomerPhone(e.target.value)}
                placeholder="0300-1234567"
                className="w-full rounded-xl border border-[#dce5e1] px-3 py-2.5 text-[10px] outline-none focus:border-[#ec6428]"
              />
            </label>
          </div>

          {(method === 'Card' || method === 'Digital' || method === 'House Account') && (
            <label className="mt-2.5 block">
              <span className="mb-1 block text-[9px] font-bold text-[#60766f]">
                {method === 'House Account' ? 'Customer Account ID / Name *' : 'Transaction / Authorization ID (Optional)'}
              </span>
              <input
                value={reference}
                onChange={e => setReference(e.target.value)}
                placeholder={method === 'House Account' ? 'e.g. Regular VIP - Mr. Tariq' : 'e.g. POS-984321 / Trx Ref'}
                className="w-full rounded-xl border border-[#dce5e1] px-3 py-2.5 text-[10px] outline-none focus:border-[#ec6428]"
              />
            </label>
          )}

          {/* Action Button */}
          <button
            type="button"
            disabled={!valid}
            onClick={handleComplete}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ec6428] py-3.5 text-xs font-black text-white shadow-lg shadow-[#ec6428]/25 transition hover:bg-[#d8581f] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check size={16} /> Confirm {method} Payment & Save Invoice
          </button>

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[8px] font-semibold text-[#8c9e99]">
            <ReceiptText size={11} /> An instant receipt preview will open once payment is confirmed.
          </div>
        </div>
      </div>
    </div>
  )
}