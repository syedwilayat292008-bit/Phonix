import { useState } from 'react'
import { LayoutGrid, BarChart3, Receipt, Truck, Sparkles, Layers } from 'lucide-react'
import type { AppMode } from '../lib/data'

interface ModeSelectorProps {
  onSelect: (mode: AppMode) => void
}

const SIMPLE_FEATURES = [
  { icon: LayoutGrid, label: 'POS Terminal' },
  { icon: Layers, label: 'Menu' },
  { icon: Receipt, label: 'Invoices' },
  { icon: BarChart3, label: 'Daily Reports' },
  { icon: Truck, label: 'Expenses' },
]

export function ModeSelector({ onSelect }: ModeSelectorProps) {
  const [selected, setSelected] = useState<AppMode | null>(null)

  return (
    <div className="fixed inset-0 z-[200] grid place-items-center bg-[#0b1c19]/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-[28px] bg-white shadow-2xl">
        {/* Header */}
        <div className="bg-[#102825] px-8 pb-7 pt-10 text-white">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-[#f36b2b] shadow-[0_10px_28px_rgba(243,107,43,.4)]">
            <Sparkles size={26} />
          </div>
          <h1 className="text-center text-2xl font-extrabold tracking-tight">Choose Your Mode</h1>
          <p className="mx-auto mt-2 max-w-md text-center text-sm text-white/55">
            Set up how your POS looks on first launch. You can switch modes anytime later from the profile menu.
          </p>
        </div>

        {/* Options */}
        <div className="grid gap-4 p-6 md:grid-cols-2">
          {/* SIMPLE */}
          <button
            type="button"
            onClick={() => setSelected('simple')}
            className={`group relative flex flex-col rounded-2xl border-2 p-5 text-left transition ${
              selected === 'simple'
                ? 'border-[#f36b2b] bg-[#fff7f2] shadow-lg'
                : 'border-[#e3e9e6] bg-white hover:border-[#f36b2b]/40'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#f36b2b] text-white">
                <LayoutGrid size={20} />
              </div>
              {selected === 'simple' && (
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#f36b2b] text-white">✓</span>
              )}
            </div>
            <h2 className="text-base font-extrabold text-[#142824]">Simple Mode</h2>
            <p className="mt-1 text-xs font-medium text-[#5a716a]">
              A lean counter setup — just what you need to run sales.
            </p>
            <ul className="mt-4 space-y-1.5">
              {SIMPLE_FEATURES.map((f) => (
                <li key={f.label} className="flex items-center gap-2 text-[11px] font-semibold text-[#536c65]">
                  <f.icon size={13} className="text-[#f36b2b]" />
                  {f.label}
                </li>
              ))}
            </ul>
          </button>

          {/* DEFAULT */}
          <button
            type="button"
            onClick={() => setSelected('default')}
            className={`group relative flex flex-col rounded-2xl border-2 p-5 text-left transition ${
              selected === 'default'
                ? 'border-[#2e8a5b] bg-[#eafaf1] shadow-lg'
                : 'border-[#e3e9e6] bg-white hover:border-[#2e8a5b]/40'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#2e8a5b] text-white">
                <Layers size={20} />
              </div>
              {selected === 'default' && (
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#2e8a5b] text-white">✓</span>
              )}
            </div>
            <h2 className="text-base font-extrabold text-[#142824]">Default Mode</h2>
            <p className="mt-1 text-xs font-medium text-[#5a716a]">
              The full restaurant system — every module, untouched.
            </p>
            <ul className="mt-4 space-y-1.5">
              {[
                'POS Terminal', 'Table Management', 'Kitchen Display',
                'Inventory & Menu', 'Invoices', 'Daily Reports',
                'Expenses & Suppliers', 'Staff & Access', 'Shifts', 'Settings',
              ].map((label) => (
                <li key={label} className="flex items-center gap-2 text-[11px] font-semibold text-[#536c65]">
                  <Layers size={13} className="text-[#2e8a5b]" />
                  {label}
                </li>
              ))}
            </ul>
          </button>
        </div>

        {/* Action */}
        <div className="flex justify-end gap-3 border-t border-[#eef2f0] bg-[#f7faf9] px-6 py-4">
          <button
            type="button"
            onClick={() => onSelect('default')}
            className="rounded-xl px-5 py-2.5 text-xs font-bold text-[#5a716a] transition hover:bg-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => selected && onSelect(selected)}
            className={`rounded-xl px-6 py-2.5 text-xs font-black text-white shadow-md transition ${
              selected === 'simple'
                ? 'bg-[#f36b2b] hover:bg-[#de5c1f]'
                : selected === 'default'
                ? 'bg-[#2e8a5b] hover:bg-[#247049]'
                : 'bg-[#c5d2ce] cursor-not-allowed'
            }`}
          >
            Confirm & Continue
          </button>
        </div>
      </div>
    </div>
  )
}
