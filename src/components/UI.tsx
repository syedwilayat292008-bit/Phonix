import { useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Check, Flame, Printer, Scissors, X } from 'lucide-react'
import type { BusinessProfile, KitchenOrder, StockItem } from '../lib/data'
import { money } from '../lib/data'

export function StatCard({
  icon: Icon,
  label,
  value,
  meta,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: string
  meta: string
  tone: 'orange' | 'blue' | 'green' | 'red'
}) {
  const styles = {
    orange: 'bg-[#fff0e8] text-[#e36127]',
    blue:   'bg-[#eaf0fb] text-[#5571ad]',
    green:  'bg-[#e8f6ed] text-[#2f9062]',
    red:    'bg-[#fff0ed] text-[#d95343]',
  }

  return (
    <div className="rounded-2xl border border-[#dfe6e2] bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#68827c]">{label}</p>
          <p className="mt-2 text-2xl font-black tracking-tight text-[#142824] sm:text-3xl">{value}</p>
          <p className="mt-1.5 text-xs font-medium text-[#7c948e]">{meta}</p>
        </div>
        <span className={`grid h-12 w-12 place-items-center rounded-2xl shadow-sm ${styles[tone]}`}>
          <Icon size={22} />
        </span>
      </div>
    </div>
  )
}

export function Field({
  label,
  value,
  onChange,
  type = 'text',
  wide = false,
  placeholder = '',
}: {
  label: string
  value: string
  onChange: (s: string) => void
  type?: string
  wide?: boolean
  placeholder?: string
}) {
  return (
    <label className={wide ? 'sm:col-span-2' : ''}>
      <span className="mb-2 block text-xs font-bold text-[#455c56]">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="w-full rounded-xl border border-[#d2ddd7] bg-[#fbfdfc] px-4 py-3 text-sm font-semibold text-[#142824] outline-none transition placeholder:text-[#a0b2ac] focus:border-[#f36b2b] focus:bg-white focus:ring-2 focus:ring-[#f36b2b]/15"
      />
    </label>
  )
}

export function InventoryModal({
  item,
  onSave,
  onClose,
}: {
  item: StockItem | null
  onSave: (item: StockItem) => void
  onClose: () => void
}) {
  const [form, setForm] = useState<StockItem>(
    item || { id: 0, name: '', category: 'Produce', stock: 0, unit: 'kg', par: 0, cost: 0, supplier: '' }
  )

  const update = (key: keyof StockItem, value: string | number) =>
    setForm(current => ({ ...current, [key]: value }))

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0c1e1b]/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl sm:p-7">
        <div className="mb-6 flex items-start justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-[#f36b2b]">Inventory Management</p>
            <h2 className="mt-1 text-xl font-black text-[#142824] sm:text-2xl">
              {item ? 'Edit stock item' : 'Add new stock item'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-10 w-10 place-items-center rounded-full bg-[#f0f4f2] text-[#60766f] transition hover:bg-[#e4ede9]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Item name" value={form.name} placeholder="e.g. Mozzarella Cheese" onChange={v => update('name', v)} wide />
          <Field label="Category" value={form.category} placeholder="e.g. Dairy / Produce" onChange={v => update('category', v)} />
          <Field label="Supplier" value={form.supplier} placeholder="e.g. Metro Wholesale" onChange={v => update('supplier', v)} />
          <Field label="Current stock" type="number" value={String(form.stock)} onChange={v => update('stock', Number(v))} />
          <Field label="Unit" value={form.unit} placeholder="kg, ltr, pcs, pack" onChange={v => update('unit', v)} />
          <Field label="Par level (Min Alert)" type="number" value={String(form.par)} onChange={v => update('par', Number(v))} />
          <Field label="Unit cost (Rs)" type="number" value={String(form.cost)} onChange={v => update('cost', Number(v))} />
        </div>

        <div className="mt-7 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[#dfe6e2] py-3.5 text-sm font-bold text-[#516b64] transition hover:bg-[#f3f6f4]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!form.name || !form.supplier}
            onClick={() => onSave(form)}
            className="flex-1 rounded-xl bg-[#f36b2b] py-3.5 text-sm font-black text-white shadow-lg shadow-[#f36b2b]/25 transition hover:bg-[#df5a20] disabled:opacity-40"
          >
            Save Stock Item
          </button>
        </div>
      </div>
    </div>
  )
}

export function ReceiptModal({
  order,
  onClose,
  notify,
  business,
  cashier,
  initialPaperSize = '80mm',
  onComplete,
}: {
  order: KitchenOrder
  onClose: () => void
  notify: (s: string) => void
  business: BusinessProfile
  cashier: string
  initialPaperSize?: '58mm' | '80mm'
  onComplete?: () => void
}) {
  const [paperSize, setPaperSize] = useState<'58mm' | '80mm'>(initialPaperSize)
  const receiptRef = useRef<HTMLElement>(null)

  const subtotal =
    order.subtotal ?? order.items.reduce((sum, item) => sum + (item.unitPrice || 0) * item.qty, 0)
  const tax = order.taxAmount ?? 0
  const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0)
  const orderYear = new Date(order.createdAt).getFullYear()
  const receiptNumber = order.receiptNumber || `INV-${order.id.replace('K-', '')}-${orderYear}`
  const orderDate = new Date(order.createdAt).toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  const print = () => {
    const printWindow = window.open(
      '',
      'phoenix-thermal-print',
      `width=${paperSize === '58mm' ? 440 : 580},height=840,resizable=yes,scrollbars=yes`
    )
    if (!printWindow || !receiptRef.current) return notify('Allow popups to open the print window')

    const width = paperSize === '58mm' ? '58mm' : '80mm'

    printWindow.document.write(`<!doctype html><html><head><title>${business.companyName} • ${order.id}</title><style>
      @page{size:${width} auto;margin:0}
      *{box-sizing:border-box}
      html,body{margin:0;background:#e8ecea;font-family:'Courier New',Courier,monospace;color:#000;font-size:${paperSize === '58mm' ? '11px' : '13px'};line-height:1.4}
      .print-bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:14px 18px;background:#173b35;color:#fff;font-family:Arial,sans-serif}
      .print-bar b{font-size:14px}
      .print-bar span{display:block;margin-top:3px;font-size:11px;opacity:.7}
      .print-bar button{border:0;border-radius:10px;background:#f36b2b;color:#fff;padding:10px 18px;font-size:13px;font-weight:bold;cursor:pointer}
      .sheet{width:${width};min-height:100vh;margin:20px auto;background:#fff;box-shadow:0 16px 45px rgba(0,0,0,.2)}
      article{width:${width}!important;background:#fff}
      .thermal-content{padding:8mm 5mm 8mm;font-family:'Courier New',Courier,monospace}
      .text-center{text-align:center}.text-right{text-align:right}.font-black,.font-bold{font-weight:bold}
      .uppercase{text-transform:uppercase}.grid{display:grid}.grid-cols-2{grid-template-columns:repeat(2,1fr)}
      .flex{display:flex}.items-center{align-items:center}.items-start{align-items:flex-start}
      .justify-between{justify-content:space-between}.justify-center{justify-content:center}
      .thermal-divider{display:flex;align-items:center;gap:6px;white-space:nowrap;margin:12px 0;font-weight:bold;font-size:12px}
      .thermal-divider:before,.thermal-divider:after{height:1px;flex:1;content:'';background:#000}
      .thermal-rule{border-top:1px dashed #000;margin:12px 0}
      .thermal-double-rule{height:4px;border-top:1px solid #000;border-bottom:1px solid #000;margin:10px 0}
      .thermal-cut-line{border-top:1px dashed #000}
      .thermal-barcode{background:repeating-linear-gradient(90deg,#000 0 1.5px,transparent 1.5px 3px,#000 3px 6px,transparent 6px 8px,#000 8px 10px,transparent 10px 14px,#000 14px 17px,transparent 17px 20px);height:42px;width:80%;margin:12px auto 4px}
      .item-grid{display:grid;grid-template-columns:1fr 28px 72px;gap:6px}
      .logo{width:48px;height:48px;object-fit:contain;margin:0 auto 8px}
      @media print{
        body{background:#fff}
        .print-bar{display:none}
        .sheet{margin:0;box-shadow:none}
      }
    </style></head><body><div class="print-bar"><div><b>Thermal print preview • ${paperSize}</b><span>${business.companyName} • ${order.id}</span></div><button onclick="window.print()">Print Receipt</button></div><div class="sheet">${receiptRef.current.outerHTML}</div><script>setTimeout(function(){window.print();},400);</script></body></html>`)
    printWindow.document.close()
    printWindow.focus()
    notify(`${paperSize} receipt sent to printer`)
    if (onComplete) window.setTimeout(onComplete, 250)
  }

  return (
    <div className="thermal-modal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-[#0c1e1b]/70 p-4 backdrop-blur-sm sm:items-center">
      <div className="thermal-preview my-auto w-full max-w-[460px]">
        
        {/* Header Bar */}
        <div className="no-print mb-3 flex items-center justify-between rounded-2xl border border-white/10 bg-[#17312d] p-4 text-white shadow-xl">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f36b2b]">
              <Printer size={20} />
            </span>
            <div>
              <p className="text-sm font-extrabold text-white">Thermal Receipt Preview</p>
              <p className="text-xs text-white/60">Choose standard roll width for printing</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bill preview"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <X size={18} />
          </button>
        </div>

        {/* Paper Toggle Controls */}
        <div className="no-print mb-3 flex items-center justify-between rounded-2xl bg-white p-3 shadow-lg">
          <div className="flex rounded-xl bg-[#edf2ef] p-1">
            {(['58mm', '80mm'] as const).map(size => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperSize(size)}
                className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                  paperSize === size ? 'bg-[#173b35] text-white shadow-sm' : 'text-[#627a74] hover:text-[#173b35]'
                }`}
              >
                {size} Roll
              </button>
            ))}
          </div>
          <span className="flex items-center gap-1.5 pr-2 text-xs font-bold text-[#3d5e56]">
            <Check size={15} className="text-[#38a36b]" /> Printer Ready
          </span>
        </div>

        {/* Live Thermal Receipt Canvas */}
        <div className="flex justify-center overflow-x-auto py-1">
          <article
            ref={receiptRef}
            className={`thermal-receipt receipt thermal-paper bg-white text-black shadow-[0_18px_55px_rgba(0,0,0,.28)] ${
              paperSize === '58mm' ? 'paper-58 w-[58mm]' : 'paper-80 w-[80mm]'
            }`}
          >
            <div className="thermal-content px-[5mm] pb-[8mm] pt-[8mm] font-mono text-[12px] leading-relaxed">
              <div className="text-center">
                {business.logo ? (
                  <img src={business.logo} alt="" className="logo mx-auto mb-2 h-12 w-12 object-contain" />
                ) : (
                  <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full border-2 border-black">
                    <Flame size={24} fill="currentColor" />
                  </div>
                )}
                <h2 className="text-base font-black uppercase leading-tight tracking-tight">
                  {business.companyName}
                </h2>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-black/80">{business.restaurantType}</p>
                <p className="mt-1.5 text-[11px] leading-normal">
                  {business.address}
                  <br />
                  Ph: {business.phone}
                </p>
              </div>

              <div className="thermal-divider my-3 text-center text-xs font-black">CUSTOMER INVOICE</div>

              <div className="grid grid-cols-2 gap-y-1.5 text-[11px] leading-tight">
                <span className="font-semibold text-black/75">Invoice #:</span>
                <b className="text-right font-black">{receiptNumber}</b>
                <span className="font-semibold text-black/75">Order ID:</span>
                <b className="text-right font-black">{order.id}</b>
                <span className="font-semibold text-black/75">Date:</span>
                <b className="text-right font-bold">{orderDate}</b>
                <span className="font-semibold text-black/75">Time:</span>
                <b className="text-right font-bold">{order.placed}</b>
                <span className="font-semibold text-black/75">Service:</span>
                <b className="text-right font-bold">{order.source}</b>
                <span className="font-semibold text-black/75">Location / Table:</span>
                <b className="text-right font-black">{order.table}</b>
                <span className="font-semibold text-black/75">Cashier:</span>
                <b className="text-right font-bold">{cashier}</b>
              </div>

              <div className="thermal-rule my-3" />
              <div className="item-grid grid grid-cols-[1fr_28px_72px] gap-1 text-xs font-black uppercase">
                <span>Item</span>
                <span className="text-center">Qty</span>
                <span className="text-right">Price</span>
              </div>
              <div className="thermal-rule my-2" />

              <div className="space-y-2.5">
                {order.items.map(item => {
                  const unitPrice = item.unitPrice || order.total / itemCount
                  return (
                    <div
                      key={item.name}
                      className="item-grid grid grid-cols-[1fr_28px_72px] items-start gap-1 text-[11px] leading-tight"
                    >
                      <div>
                        <b className="block text-xs font-black">{item.name}</b>
                        <span className="text-[10px] text-black/70">@ {money(unitPrice)}</span>
                        {item.note && <span className="block text-[10px] italic">Note: {item.note}</span>}
                      </div>
                      <b className="text-center font-bold">{item.qty}</b>
                      <b className="text-right font-black">{money(unitPrice * item.qty)}</b>
                    </div>
                  )
                })}
              </div>

              <div className="thermal-rule my-3" />
              <div className="space-y-1.5 text-xs font-semibold">
                <p className="flex justify-between">
                  <span className="text-black/75">Items ({itemCount})</span>
                  <span>{money(subtotal)}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-black/75">Subtotal</span>
                  <b>{money(subtotal)}</b>
                </p>
                {Boolean(order.discountAmount) && (
                  <p className="flex justify-between text-black">
                    <span>Discount ({order.discountRate || 0}%)</span>
                    <b>−{money(order.discountAmount || 0)}</b>
                  </p>
                )}
                <p className="flex justify-between">
                  <span className="text-black/75">Tax ({order.taxRate || 0}%)</span>
                  <b>{money(tax)}</b>
                </p>
              </div>

              <div className="thermal-double-rule my-2.5" />
              <div className="flex items-center justify-between text-sm font-black">
                <span>TOTAL AMOUNT</span>
                <span className="text-base font-black">{money(order.total)}</span>
              </div>
              <div className="thermal-double-rule my-2.5" />

              <div className="space-y-1.5 text-[11px]">
                <p className="flex justify-between">
                  <span className="text-black/75">Payment Method:</span>
                  <b className="font-bold">{(order.paymentMethod || 'Cash').toUpperCase()}</b>
                </p>
                {order.paymentReference && (
                  <p className="flex justify-between">
                    <span className="text-black/75">Reference:</span>
                    <b className="font-bold">{order.paymentReference}</b>
                  </p>
                )}
                <p className="flex justify-between">
                  <span className="text-black/75">Amount Paid:</span>
                  <b>{money(order.amountTendered || order.total)}</b>
                </p>
                <p className="flex justify-between">
                  <span className="text-black/75">Change Returned:</span>
                  <b>{money(order.change || 0)}</b>
                </p>
              </div>

              <div className="my-4 text-center">
                <div className="thermal-barcode mx-auto h-11 w-[85%]" />
                <p className="mt-1 text-[10px] font-bold tracking-widest">{receiptNumber.replaceAll('-', '')}</p>
              </div>

              <div className="thermal-rule mb-3" />
              <div className="text-center">
                <p className="text-xs font-black">THANK YOU FOR DINING WITH US!</p>
                <p className="mt-1 text-[10px] leading-tight text-black/80">
                  We hope to serve you again soon.
                  <br />
                  Please keep this invoice for your records.
                </p>
                <p className="mt-2 text-[8px] font-bold uppercase tracking-wider text-black/60">
                  Powered by Phoenix Restro POS • LAN Server
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2 text-[10px]">
                <span className="thermal-cut-line flex-1" />
                <Scissors size={14} />
                <span className="thermal-cut-line flex-1" />
              </div>
            </div>
          </article>
        </div>

        {/* Modal Bottom Actions */}
        <div className="no-print mt-3 grid grid-cols-[1fr_2fr] gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-white/20 bg-white/10 py-3.5 text-sm font-bold text-white transition hover:bg-white/20"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={print}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#f36b2b] py-3.5 text-sm font-black text-white shadow-xl shadow-[#f36b2b]/35 transition hover:bg-[#df5a20]"
          >
            <Printer size={18} /> Print {paperSize} Thermal Bill
          </button>
        </div>
      </div>
    </div>
  )
}