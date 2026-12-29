import { useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChefHat,
  Database,
  FileCheck,
  FileJson,
  Flame,
  FolderInput,
  ImagePlus,
  KeyRound,
  Layers,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Store,
  Upload,
  UserRound,
  UtensilsCrossed,
  WalletCards,
} from 'lucide-react'
import type {
  BusinessProfile,
  DiningTable,
  Invoice,
  KitchenOrder,
  Product,
  StaffMember,
  StockItem,
} from '../lib/data'
import { normalizeProduct, normalizeStockItem } from '../lib/data'
import { STORAGE_KEYS, writeStorage } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'

const restaurantTypes = [
  'Fast Food',
  'Cafe',
  'Full-service Restaurant',
  'Mini Restaurant',
  'Bakery & Cafe',
  'Food Truck',
  'Bar & Bistro',
  'Cloud Kitchen',
]

const currencies = [
  ['PKR', 'Rs', 'Pakistani Rupee'],
  ['USD', '$', 'US Dollar'],
  ['EUR', '€', 'Euro'],
  ['GBP', '£', 'British Pound'],
  ['INR', '₹', 'Indian Rupee'],
  ['AED', 'د.إ', 'UAE Dirham'],
  ['SAR', '﷼', 'Saudi Riyal'],
  ['BDT', '৳', 'Bangladeshi Taka'],
  ['CAD', 'C$', 'Canadian Dollar'],
  ['AUD', 'A$', 'Australian Dollar'],
  ['JPY', '¥', 'Japanese Yen'],
]

const emptyProfile: BusinessProfile = {
  companyName: '',
  restaurantType: 'Fast Food',
  phone: '',
  address: '',
  currency: 'PKR',
  logo: '',
  ownerName: '',
  staffPin: '',
}

interface ParsedBackupData {
  restaurantProfile?: {
    name?: string
    companyName?: string
    tagline?: string
    phone?: string
    whatsapp?: string
    email?: string
    address?: string
    city?: string
    currency?: string
    currencySymbol?: string
    defaultTaxRate?: number
    receiptHeader?: string
    receiptFooter?: string
  }
  profile?: BusinessProfile
  inventory?: StockItem[]
  menuProducts?: Product[]
  recipeMappings?: Record<string, unknown>
  invoices?: Invoice[]
  orders?: KitchenOrder[]
  tables?: DiningTable[]
  staff?: StaffMember[]
  version?: string
  exportDate?: string
  type?: string
}

export function Onboarding({
  onComplete,
}: {
  onComplete: (profile: BusinessProfile, importedBackup?: ParsedBackupData) => void
}) {
  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { saveProfile } = usePhoenixSync()
  // Mode: 'choice' (initial prompt) | 'wizard' (3-step manual setup) | 'import-preview' (validating uploaded JSON)
  const [mode, setMode] = useState<'choice' | 'wizard' | 'import-preview'>('choice')
  const [step, setStep] = useState(1)
  const [profile, setProfile] = useState<BusinessProfile>(emptyProfile)
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')

  // Import JSON states
  const [importedData, setImportedData] = useState<ParsedBackupData | null>(null)
  const [importedFileName, setImportedFileName] = useState('')
  const [importPin, setImportPin] = useState('')
  const [importOwner, setImportOwner] = useState('')

  const fileRef = useRef<HTMLInputElement>(null)
  const jsonImportRef = useRef<HTMLInputElement>(null)

  const update = <K extends keyof BusinessProfile>(key: K, value: BusinessProfile[K]) =>
    setProfile((current) => ({ ...current, [key]: value }))

  const readLogo = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setError('Please choose an image file')
    if (file.size > 2_000_000) return setError('Logo must be smaller than 2 MB')
    const reader = new FileReader()
    reader.onload = () => {
      update('logo', String(reader.result))
      setError('')
    }
    reader.readAsDataURL(file)
  }

  // Handle Upload of Backup / Menu & Inventory JSON
  const handleJsonUpload = (file?: File) => {
    if (!file) return
    setError('')
    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
      setError('Please upload a valid .json file (e.g. cheese_bar_data.json or full backup)')
      return
    }

    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target?.result))

        // Validate structure (must have either profile/restaurantProfile, menuProducts, or inventory)
        const hasProfile = Boolean(parsed.restaurantProfile || parsed.profile)
        const hasMenu = Array.isArray(parsed.menuProducts) && parsed.menuProducts.length > 0
        const hasInventory = Array.isArray(parsed.inventory) && parsed.inventory.length > 0

        if (!hasProfile && !hasMenu && !hasInventory) {
          setError('This JSON file does not contain recognized Phoenix POS data (menu, inventory, or profile).')
          return
        }

        setImportedFileName(file.name)
        setImportedData(parsed)

        // Pre-populate profile fields from JSON if available
        const rawProfile = parsed.restaurantProfile || parsed.profile || {}
        const companyName = rawProfile.name || rawProfile.companyName || file.name.replace('.json', '')
        const address = [rawProfile.address, rawProfile.city].filter(Boolean).join(', ')
        const phone = rawProfile.phone || rawProfile.whatsapp || ''
        const currency = rawProfile.currency || 'PKR'

        setImportOwner(rawProfile.ownerName || 'Admin')
        setImportPin(rawProfile.staffPin || '1234')

        setProfile((prev) => ({
          ...prev,
          companyName,
          address,
          phone,
          currency,
          ownerName: rawProfile.ownerName || 'Admin',
          staffPin: rawProfile.staffPin || '1234',
        }))

        setMode('import-preview')
      } catch {
        setError('Could not parse JSON file. Please ensure it is clean, valid JSON format.')
      }
    }
    reader.readAsText(file)
  }

  // Execute restore from imported JSON
  const executeImport = () => {
    if (!importedData) return
    setError('')

    const finalPin = importPin.trim() || '1234'
    if (!/^\d{4,6}$/.test(finalPin)) {
      setError('Owner PIN must be 4 to 6 numbers')
      return
    }

    // Imported profiles may use legacy field names — read tolerantly from a record.
    const rawProf = (
      importedData.restaurantProfile || importedData.profile || {}
    ) as Record<string, unknown>
    const finalProfile: BusinessProfile = {
      companyName:
        String(rawProf.name ?? rawProf.companyName ?? profile.companyName ?? ''),
      restaurantType: String(rawProf.restaurantType ?? profile.restaurantType ?? ''),
      phone: String(rawProf.phone ?? rawProf.whatsapp ?? profile.phone ?? ''),
      address:
        [rawProf.address, rawProf.city].filter(Boolean).join(', ') ||
        profile.address ||
        '',
      currency: String(rawProf.currency ?? profile.currency ?? 'PKR'),
      logo: String(rawProf.logo ?? profile.logo ?? ''),
      ownerName: importOwner.trim() || 'Admin',
      staffPin: finalPin,
    }

    // Hydrate localStorage datasets so POS, Kitchen, Tables, and Inventory boot up ready.
    // Normalize every imported record into the canonical schema before persisting.
    try {
      if (Array.isArray(importedData.menuProducts)) {
        const menu = importedData.menuProducts.map((p, i) => normalizeProduct(p, i))
        writeStorage(STORAGE_KEYS.MENU, menu, STORAGE_KEYS.MENU_LEGACY)
      }
      if (Array.isArray(importedData.inventory)) {
        const stock = importedData.inventory.map((it, i) => normalizeStockItem(it, i))
        writeStorage(STORAGE_KEYS.INVENTORY, stock, STORAGE_KEYS.INVENTORY_LEGACY)
      }
      if (Array.isArray(importedData.invoices)) {
        writeStorage(STORAGE_KEYS.INVOICES, importedData.invoices, STORAGE_KEYS.INVOICES_LEGACY)
      }
      if (Array.isArray(importedData.tables)) {
        writeStorage(STORAGE_KEYS.TABLES, importedData.tables, STORAGE_KEYS.TABLES_LEGACY)
      }
      if (Array.isArray(importedData.orders)) {
        writeStorage(STORAGE_KEYS.ORDERS, importedData.orders, STORAGE_KEYS.ORDERS_LEGACY)
      }
      if (Array.isArray(importedData.staff)) {
        writeStorage(STORAGE_KEYS.STAFF, importedData.staff, STORAGE_KEYS.STAFF_LEGACY)
      }
      writeStorage(STORAGE_KEYS.PROFILE, finalProfile, STORAGE_KEYS.PROFILE_LEGACY)
    } catch (e) {
      console.warn('Storage quota warning while restoring database:', e)
    }

    // Persist the profile through the sync layer so other terminals receive it.
    try {
      saveProfile(finalProfile)
    } catch (e) {
      console.warn('Failed to sync onboarding profile via Phoenix sync:', e)
    }

    onComplete(finalProfile, importedData)
  }

  const next = () => {
    setError('')
    if (step === 1 && (!profile.companyName.trim() || !profile.ownerName.trim() || !profile.phone.trim())) {
      return setError('Add your business name, owner name, and phone number')
    }
    if (step === 2 && !profile.address.trim()) {
      return setError('Add the restaurant address')
    }
    if (step === 3) {
      if (!/^\d{4,6}$/.test(profile.staffPin)) return setError('PIN must contain 4 to 6 numbers')
      if (profile.staffPin !== confirmPin) return setError('PIN confirmation does not match')
      // Persist the profile through the sync layer so other terminals receive it.
      try {
        saveProfile(profile)
      } catch (e) {
        console.warn('Failed to sync onboarding profile via Phoenix sync:', e)
      }
      onComplete(profile)
      return
    }
    setStep((current) => current + 1)
  }

  return (
    <div className="min-h-screen bg-[#0f2824] text-[#172624]">
      <div className="grid min-h-screen lg:grid-cols-[.82fr_1.18fr]">
        {/* Left Branding Panel */}
        <aside className="relative hidden overflow-hidden border-r border-white/8 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="absolute -left-32 top-1/4 h-96 w-96 rounded-full bg-[#f36b2b]/12 blur-3xl" />
          <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-[#56c28c]/10 blur-3xl" />

          <div className="relative flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-[15px] bg-[#f36b2b] shadow-[0_10px_28px_rgba(243,107,43,.3)]">
              <Flame size={23} fill="currentColor" />
            </span>
            <div>
              <p className="text-lg font-black tracking-tight">Phoenix</p>
              <p className="text-[9px] font-bold uppercase tracking-[.22em] text-white/40">Restro POS</p>
            </div>
          </div>

          <div className="relative max-w-md">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#f59368]">
              {mode === 'choice'
                ? 'Quick Launch Hub'
                : mode === 'import-preview'
                ? 'Restore Database'
                : 'Set up once. Serve faster.'}
            </p>
            <h1 className="mt-4 text-4xl font-black leading-[1.15] tracking-[-.045em]">
              {mode === 'choice' ? (
                <>
                  Start Fresh or
                  <br />
                  Import Backup.
                </>
              ) : mode === 'import-preview' ? (
                <>
                  Review &amp; Launch
                  <br />
                  Your Restaurant.
                </>
              ) : (
                <>
                  Your restaurant,
                  <br />
                  ready in minutes.
                </>
              )}
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-7 text-white/48">
              {mode === 'choice'
                ? 'Configure your restaurant brand from scratch or upload a complete pre-made JSON menu and inventory package.'
                : mode === 'import-preview'
                ? 'Verify the detected menu items, ingredients, and receipt settings before loading them into your POS.'
                : 'Personalize Phoenix for your brand, secure staff access, and start taking orders with confidence.'}
            </p>

            {/* Stepper info */}
            <div className="mt-10 space-y-4">
              {[
                ['01', 'Business identity', 'Your name, logo, and restaurant style'],
                ['02', 'Location & currency', 'Local details for bills and reports'],
                ['03', 'Secure access', 'Owner PIN and staff-ready permissions'],
              ].map((item, index) => {
                const isActive = mode === 'wizard' && step === index + 1
                const isDone = mode === 'wizard' && step > index + 1
                return (
                  <div
                    key={item[0]}
                    className={`flex items-center gap-4 rounded-2xl border p-4 transition ${
                      isActive
                        ? 'border-white/18 bg-white/9'
                        : isDone
                        ? 'border-[#64c895]/20 bg-[#64c895]/8'
                        : 'border-white/6 bg-white/[.025]'
                    }`}
                  >
                    <span
                      className={`grid h-9 w-9 place-items-center rounded-xl text-[10px] font-black ${
                        isDone
                          ? 'bg-[#58bb88] text-white'
                          : isActive
                          ? 'bg-[#f36b2b] text-white'
                          : 'bg-white/6 text-white/35'
                      }`}
                    >
                      {isDone ? <Check size={15} /> : item[0]}
                    </span>
                    <div>
                      <p className="text-xs font-extrabold">{item[1]}</p>
                      <p className="mt-1 text-[9px] text-white/38">{item[2]}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <p className="relative text-[9px] text-white/25">Phoenix v2.4 • Production LAN Edition</p>
        </aside>

        {/* Right Action Container */}
        <main className="flex min-h-screen items-center justify-center bg-[#f4f7f5] p-4 sm:p-8">
          <div className="w-full max-w-[650px]">
            {/* Mobile Header */}
            <div className="mb-6 flex items-center justify-between lg:hidden">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f36b2b] text-white">
                  <Flame size={19} fill="currentColor" />
                </span>
                <b>Phoenix Restro POS</b>
              </div>
              <span className="text-[9px] font-bold text-[#81948f]">
                {mode === 'wizard' ? `STEP ${step} / 3` : 'ONBOARDING'}
              </span>
            </div>

            <div className="rounded-[28px] border border-[#dce5e1] bg-white p-5 shadow-[0_22px_70px_rgba(20,54,46,.08)] sm:p-8">
              {/* ========================================================= */}
              {/* SCREEN 0: START NEW OR IMPORT OLD BACKUP CHOICE           */}
              {/* ========================================================= */}
              {mode === 'choice' && (
                <div>
                  <div className="mb-7 flex items-start justify-between">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[.16em] text-[#ec6428]">
                        Welcome Setup
                      </p>
                      <h2 className="mt-2 text-2xl font-black tracking-[-.035em]">
                        How would you like to start?
                      </h2>
                      <p className="mt-2 text-[11px] leading-5 text-[#758983]">
                        Choose whether to begin with a blank slate or restore an existing restaurant database.
                      </p>
                    </div>
                    <span className="hidden h-12 w-12 place-items-center rounded-2xl bg-[#fff0e8] text-[#ec6428] sm:grid">
                      <Sparkles size={21} />
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Option 1: Start New */}
                    <button
                      onClick={() => {
                        setMode('wizard')
                        setStep(1)
                        setError('')
                      }}
                      className="group flex flex-col justify-between rounded-2xl border-2 border-[#dce5e1] bg-[#fcfdfd] p-5 text-left transition hover:-translate-y-1 hover:border-[#f36b2b] hover:bg-[#fff9f6] hover:shadow-lg"
                    >
                      <div>
                        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#fff0e8] text-[#f36b2b] transition group-hover:scale-105">
                          <Store size={22} />
                        </span>
                        <h3 className="mt-4 text-sm font-black text-[#172624]">
                          Start Fresh Setup
                        </h3>
                        <p className="mt-2 text-[10px] leading-5 text-[#6c827b]">
                          Configure your business name, currency, address, and secure owner PIN from scratch in 3 simple steps.
                        </p>
                      </div>
                      <div className="mt-6 flex items-center gap-1.5 text-[10px] font-extrabold text-[#f36b2b]">
                        <span>Create new restaurant</span>
                        <ArrowRight size={13} className="transition group-hover:translate-x-1" />
                      </div>
                    </button>

                    {/* Option 2: Import Backup / JSON Menu */}
                    <button
                      onClick={() => jsonImportRef.current?.click()}
                      className="group flex flex-col justify-between rounded-2xl border-2 border-[#dce5e1] bg-[#fcfdfd] p-5 text-left transition hover:-translate-y-1 hover:border-[#339163] hover:bg-[#f2fbf6] hover:shadow-lg"
                    >
                      <div>
                        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#eaf7f0] text-[#329062] transition group-hover:scale-105">
                          <FolderInput size={22} />
                        </span>
                        <h3 className="mt-4 text-sm font-black text-[#172624]">
                          Import JSON Data / Backup
                        </h3>
                        <p className="mt-2 text-[10px] leading-5 text-[#6c827b]">
                          Load an exported backup or pre-made restaurant package (e.g. Cheese Bar menu, inventory, and recipes).
                        </p>
                      </div>
                      <div className="mt-6 flex items-center gap-1.5 text-[10px] font-extrabold text-[#329062]">
                        <Upload size={13} />
                        <span>Upload JSON file</span>
                      </div>
                    </button>
                  </div>

                  {/* Hidden JSON File Input */}
                  <input
                    ref={jsonImportRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => handleJsonUpload(e.target.files?.[0])}
                    className="hidden"
                  />

                  {error && (
                    <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#f0c8ba] bg-[#fff2ed] px-4 py-3 text-[10px] font-bold text-[#c9522c]">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="mt-8 rounded-2xl border border-[#e2ece7] bg-[#f6faf8] p-4 text-[#59726a]">
                    <div className="flex items-start gap-3">
                      <FileJson size={18} className="mt-0.5 shrink-0 text-[#f36b2b]" />
                      <p className="text-[10px] leading-5">
                        <b>Have a menu file ready?</b> You can import <code className="rounded bg-[#e8f1ec] px-1 py-0.5 font-bold text-[#1f423b]">cheese_bar_data.json</code> to instantly populate all pizzas, burgers, crispy wings, drinks, deals, and their recipe ingredient mappings.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SCREEN: IMPORT PREVIEW & CONFIRMATION                     */}
              {/* ========================================================= */}
              {mode === 'import-preview' && importedData && (
                <div>
                  <div className="mb-6 flex items-start justify-between">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[.16em] text-[#329062]">
                        Data Detected
                      </p>
                      <h2 className="mt-1 text-2xl font-black tracking-[-.035em]">
                        Confirm Database Import
                      </h2>
                      <p className="mt-1.5 text-[10px] text-[#758983]">
                        File: <span className="font-bold text-[#173b35]">{importedFileName}</span>
                      </p>
                    </div>
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#eaf7f0] text-[#329062]">
                      <FileCheck size={21} />
                    </span>
                  </div>

                  {/* Summary Metric Badges */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-[#dce5e1] bg-[#f8faf9] p-3 text-center">
                      <UtensilsCrossed size={16} className="mx-auto text-[#f36b2b]" />
                      <p className="mt-1 text-lg font-black text-[#172624]">
                        {importedData.menuProducts?.length || 0}
                      </p>
                      <p className="text-[8px] font-bold uppercase tracking-wider text-[#7e918b]">
                        Menu Items
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#dce5e1] bg-[#f8faf9] p-3 text-center">
                      <Layers size={16} className="mx-auto text-[#329062]" />
                      <p className="mt-1 text-lg font-black text-[#172624]">
                        {importedData.inventory?.length || 0}
                      </p>
                      <p className="text-[8px] font-bold uppercase tracking-wider text-[#7e918b]">
                        Raw Stock
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#dce5e1] bg-[#f8faf9] p-3 text-center">
                      <Database size={16} className="mx-auto text-[#2b72a3]" />
                      <p className="mt-1 text-lg font-black text-[#172624]">
                        {Object.keys(importedData.recipeMappings || {}).length}
                      </p>
                      <p className="text-[8px] font-bold uppercase tracking-wider text-[#7e918b]">
                        Recipe Maps
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#dce5e1] bg-[#f8faf9] p-3 text-center">
                      <Building2 size={16} className="mx-auto text-[#a855f7]" />
                      <p className="mt-1 text-lg font-black text-[#172624]">
                        {profile.currency || 'PKR'}
                      </p>
                      <p className="text-[8px] font-bold uppercase tracking-wider text-[#7e918b]">
                        Currency
                      </p>
                    </div>
                  </div>

                  {/* Detected Details Review Card */}
                  <div className="mt-5 space-y-3 rounded-2xl border border-[#dce5e1] bg-[#fcfdfd] p-4 text-[10px]">
                    <div className="flex items-center justify-between border-b border-[#edf2f0] pb-2">
                      <span className="font-bold text-[#718881]">Restaurant Name:</span>
                      <span className="font-black text-[#172624]">{profile.companyName || 'Not specified'}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#edf2f0] pb-2">
                      <span className="font-bold text-[#718881]">Phone / WhatsApp:</span>
                      <span className="font-semibold text-[#172624]">{profile.phone || 'N/A'}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#edf2f0] pb-2">
                      <span className="font-bold text-[#718881]">Address:</span>
                      <span className="max-w-[260px] truncate font-semibold text-[#172624]">
                        {profile.address || 'N/A'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#718881]">Package Type:</span>
                      <span className="rounded-md bg-[#eaf7f0] px-2 py-0.5 font-black uppercase text-[#297851]">
                        {importedData.type || 'Full Database Package'}
                      </span>
                    </div>
                  </div>

                  {/* Owner Security Credentials */}
                  <div className="mt-5 rounded-2xl border border-[#f3e0d6] bg-[#fff9f6] p-4">
                    <p className="text-[10px] font-black text-[#b8481f]">Owner PIN for this Terminal</p>
                    <p className="mt-1 text-[8px] text-[#8c6757]">
                      Enter a 4–6 digit master PIN to secure managerial actions and shift reports.
                    </p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <OnboardField
                        label="Admin / Owner Name"
                        icon={UserRound}
                        value={importOwner}
                        onChange={setImportOwner}
                        placeholder="Owner Name"
                      />
                      <OnboardField
                        label="Master Staff PIN"
                        icon={KeyRound}
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={importPin}
                        onChange={(v) => setImportPin(v.replace(/\D/g, ''))}
                        placeholder="4–6 digits"
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#f0c8ba] bg-[#fff2ed] px-4 py-3 text-[10px] font-bold text-[#c9522c]">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="mt-6 flex items-center justify-between border-t border-[#edf1ef] pt-4">
                    <button
                      onClick={() => {
                        setMode('choice')
                        setImportedData(null)
                        setError('')
                      }}
                      className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-[9px] font-bold text-[#61766f] hover:bg-[#f2f5f3]"
                    >
                      <RotateCcw size={13} />
                      Choose Different File
                    </button>
                    <button
                      onClick={executeImport}
                      className="flex items-center gap-2 rounded-xl bg-[#329062] px-5 py-3 text-[10px] font-extrabold text-white shadow-[0_10px_24px_rgba(50,144,98,.25)] transition hover:bg-[#287951]"
                    >
                      <span>Restore &amp; Launch POS</span>
                      <Check size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SCREEN: 3-STEP FRESH SETUP WIZARD                        */}
              {/* ========================================================= */}
              {mode === 'wizard' && (
                <div>
                  <div className="mb-7 flex items-start justify-between">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[.16em] text-[#ec6428]">
                        Step {step} of 3
                      </p>
                      <h2 className="mt-2 text-2xl font-black tracking-[-.035em]">
                        {step === 1
                          ? 'Tell us about your restaurant'
                          : step === 2
                          ? 'Set your business location'
                          : 'Secure your workspace'}
                      </h2>
                      <p className="mt-2 text-[10px] leading-5 text-[#758983]">
                        {step === 1
                          ? 'These details build your brand across the POS and customer receipts.'
                          : step === 2
                          ? 'Your address and currency appear on bills, reports, and cash records.'
                          : 'Create the owner account. You can add role-based staff next.'}
                      </p>
                    </div>
                    <span className="hidden h-12 w-12 place-items-center rounded-2xl bg-[#fff0e8] text-[#ec6428] sm:grid">
                      {step === 1 ? <Store size={21} /> : step === 2 ? <MapPin size={21} /> : <ShieldCheck size={21} />}
                    </span>
                  </div>

                  {step === 1 && (
                    <div className="space-y-5">
                      <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-[#cbd9d3] bg-[#f7faf8] p-4 sm:flex-row sm:items-center">
                        <button
                          onClick={() => fileRef.current?.click()}
                          className="group grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#d5e0db] bg-white text-[#8b9c97] transition hover:border-[#f18f62]"
                        >
                          {profile.logo ? (
                            <img
                              src={profile.logo}
                              alt="Restaurant logo preview"
                              className="h-full w-full object-contain p-2"
                            />
                          ) : (
                            <span className="text-center">
                              <ImagePlus size={22} className="mx-auto text-[#ec6428]" />
                              <span className="mt-2 block text-[8px] font-bold">ADD LOGO</span>
                            </span>
                          )}
                        </button>
                        <div className="flex-1">
                          <p className="text-[11px] font-extrabold">Restaurant logo</p>
                          <p className="mt-1 text-[9px] leading-4 text-[#7d918a]">
                            PNG, JPG, WEBP, or SVG. Maximum 2 MB.
                          </p>
                          <div className="mt-3 flex gap-2">
                            <button
                              onClick={() => fileRef.current?.click()}
                              className="flex items-center gap-2 rounded-lg bg-[#173b35] px-3 py-2 text-[8px] font-extrabold text-white"
                            >
                              <Upload size={12} />
                              Upload logo
                            </button>
                            {profile.logo && (
                              <button
                                onClick={() => update('logo', '')}
                                className="rounded-lg border border-[#dce5e1] px-3 py-2 text-[8px] font-bold"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/*"
                          onChange={(event) => readLogo(event.target.files?.[0])}
                          className="sr-only"
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <OnboardField
                          label="Company / restaurant name"
                          icon={Building2}
                          value={profile.companyName}
                          onChange={(value) => update('companyName', value)}
                          placeholder="e.g. Cheese Bar"
                          wide
                        />
                        <OnboardSelect
                          label="Restaurant type"
                          icon={ChefHat}
                          value={profile.restaurantType}
                          onChange={(value) => update('restaurantType', value)}
                          options={restaurantTypes}
                        />
                        <OnboardField
                          label="Owner / manager name"
                          icon={UserRound}
                          value={profile.ownerName}
                          onChange={(value) => update('ownerName', value)}
                          placeholder="Your full name"
                        />
                        <OnboardField
                          label="Business phone"
                          icon={Phone}
                          value={profile.phone}
                          onChange={(value) => update('phone', value)}
                          placeholder="e.g. 091-3092236"
                        />
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-5">
                      <OnboardField
                        label="Restaurant address"
                        icon={MapPin}
                        value={profile.address}
                        onChange={(value) => update('address', value)}
                        placeholder="Street, plaza, city / region"
                        wide
                      />
                      <div>
                        <p className="mb-2 text-[9px] font-extrabold text-[#536c65]">Default currency</p>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {currencies.map(([code, symbol, name]) => (
                            <button
                              key={code}
                              onClick={() => update('currency', code)}
                              className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                                profile.currency === code
                                  ? 'border-[#f36b2b] bg-[#fff4ee] shadow-[0_0_0_1px_#f36b2b]'
                                  : 'border-[#dce5e1] hover:border-[#9fb2aa]'
                              }`}
                            >
                              <span
                                className={`grid h-8 min-w-8 place-items-center rounded-lg text-[11px] font-black ${
                                  profile.currency === code
                                    ? 'bg-[#f36b2b] text-white'
                                    : 'bg-[#f0f4f2] text-[#526d66]'
                                }`}
                              >
                                {symbol}
                              </span>
                              <span className="min-w-0">
                                <b className="block text-[9px]">{code}</b>
                                <span className="block truncate text-[7px] text-[#879994]">{name}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#d9e8e1] bg-[#eef8f2] p-4">
                        <div className="flex items-start gap-3">
                          <WalletCards size={17} className="mt-0.5 text-[#329062]" />
                          <div>
                            <p className="text-[10px] font-extrabold">Localize every transaction</p>
                            <p className="mt-1 text-[8px] leading-4 text-[#637c73]">
                              Phoenix will use {profile.currency} for POS totals, thermal receipts, inventory costs, and reports.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="space-y-5">
                      <div className="rounded-2xl bg-[#173b35] p-5 text-white">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/9">
                            <KeyRound size={20} />
                          </span>
                          <div>
                            <p className="text-xs font-extrabold">Owner account</p>
                            <p className="mt-1 text-[8px] text-white/45">
                              {profile.ownerName} • Full administrative access
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          {['All reports', 'Staff & shifts', 'System settings'].map((item) => (
                            <span
                              key={item}
                              className="rounded-lg bg-white/6 px-2 py-2 text-center text-[7px] font-bold text-white/60"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <OnboardField
                          label="Create staff PIN"
                          icon={KeyRound}
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={profile.staffPin}
                          onChange={(value) => update('staffPin', value.replace(/\D/g, ''))}
                          placeholder="4–6 digits"
                        />
                        <OnboardField
                          label="Confirm PIN"
                          icon={ShieldCheck}
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={confirmPin}
                          onChange={(value) => setConfirmPin(value.replace(/\D/g, ''))}
                          placeholder="Repeat PIN"
                        />
                      </div>
                      <div className="rounded-2xl border border-[#e2e8e5] p-4">
                        <p className="text-[10px] font-extrabold">What happens next?</p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          {['Open your first shift', 'Invite role-based staff', 'Start taking orders'].map(
                            (item, index) => (
                              <div
                                key={item}
                                className="flex items-center gap-2 rounded-xl bg-[#f4f7f5] p-3"
                              >
                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#e5efe9] text-[8px] font-black text-[#39735d]">
                                  {index + 1}
                                </span>
                                <span className="text-[8px] font-bold leading-3">{item}</span>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="mt-5 rounded-xl border border-[#f0c8ba] bg-[#fff2ed] px-4 py-3 text-[9px] font-bold text-[#c9522c]">
                      {error}
                    </div>
                  )}

                  <div className="mt-7 flex items-center justify-between border-t border-[#edf1ef] pt-5">
                    <div>
                      {step > 1 ? (
                        <button
                          onClick={() => {
                            setStep((current) => current - 1)
                            setError('')
                          }}
                          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-[9px] font-bold text-[#61766f] hover:bg-[#f2f5f3]"
                        >
                          <ArrowLeft size={14} />
                          Back
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setMode('choice')
                            setError('')
                          }}
                          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-[9px] font-bold text-[#61766f] hover:bg-[#f2f5f3]"
                        >
                          <ArrowLeft size={14} />
                          Switch Method
                        </button>
                      )}
                    </div>
                    <button
                      onClick={next}
                      className="flex items-center gap-2 rounded-xl bg-[#f36b2b] px-5 py-3 text-[10px] font-extrabold text-white shadow-[0_10px_24px_rgba(243,107,43,.25)] transition hover:-translate-y-0.5 hover:bg-[#df5a20]"
                    >
                      {step === 3 ? 'Launch Phoenix POS' : 'Continue'}
                      {step === 3 ? <Check size={14} /> : <ArrowRight size={14} />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <p className="mt-5 text-center text-[8px] text-[#91a19d]">
              Your setup is stored safely on this local device and synced with your Python LAN server.
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}

type IconType = typeof Building2

function OnboardField({
  label,
  icon: Icon,
  value,
  onChange,
  placeholder,
  wide = false,
  type = 'text',
  inputMode,
  maxLength,
}: {
  label: string
  icon: IconType
  value: string
  onChange: (value: string) => void
  placeholder: string
  wide?: boolean
  type?: string
  inputMode?: 'numeric'
  maxLength?: number
}) {
  return (
    <label className={wide ? 'sm:col-span-2' : ''}>
      <span className="mb-1.5 block text-[9px] font-extrabold text-[#536c65]">{label}</span>
      <span className="flex items-center gap-2.5 rounded-xl border border-[#dce5e1] bg-white px-3 transition focus-within:border-[#f36b2b] focus-within:shadow-[0_0_0_3px_rgba(243,107,43,.08)]">
        <Icon size={14} className="shrink-0 text-[#8a9c96]" />
        <input
          type={type}
          inputMode={inputMode}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="w-full bg-transparent py-3 text-[10px] font-semibold outline-none placeholder:font-normal placeholder:text-[#a7b3af]"
        />
      </span>
    </label>
  )
}

function OnboardSelect({
  label,
  icon: Icon,
  value,
  onChange,
  options,
}: {
  label: string
  icon: IconType
  value: string
  onChange: (value: string) => void
  options: string[]
}) {
  return (
    <label>
      <span className="mb-1.5 block text-[9px] font-extrabold text-[#536c65]">{label}</span>
      <span className="flex items-center gap-2.5 rounded-xl border border-[#dce5e1] bg-white px-3 focus-within:border-[#f36b2b]">
        <Icon size={14} className="shrink-0 text-[#8a9c96]" />
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full bg-transparent py-3 text-[10px] font-semibold outline-none"
        >
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </span>
    </label>
  )
}