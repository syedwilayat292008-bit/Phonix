import React, { useState, useRef, useEffect } from 'react'
import {
  Building2,
  Phone,
  MapPin,
  DollarSign,
  Download,
  Upload,
  ImagePlus,
  Database,
  Check,
  AlertTriangle,
  Layers,
  UtensilsCrossed,
  Receipt,
  Save,
  HardDrive,
  Server,
  Printer,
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
import { STORAGE_KEYS, writeStorage, getStorageBytes } from '../lib/storage'
import { usePhoenixSync } from '../lib/sync'
import { dualPrintThermal } from '../utils/print'

interface SettingsPageProps {
  businessProfile?: BusinessProfile
  profile?: BusinessProfile
  onUpdateProfile?: (profile: BusinessProfile) => void
  onSaveProfile?: (profile: BusinessProfile) => void
  setBusinessProfile?: (profile: BusinessProfile) => void
  setProfile?: (profile: BusinessProfile) => void
  menuProducts?: Product[]
  setMenuProducts?: (products: Product[]) => void
  inventory?: StockItem[]
  invoices?: Invoice[]
  orders?: KitchenOrder[]
  setOrders?: (orders: KitchenOrder[]) => void
  tables?: DiningTable[]
  staff?: StaffMember[]
  onRestoreBackup?: (backupData: BackupData, type: 'full' | 'menu' | 'inventory' | 'invoices') => void
  notify?: (message: string) => void
  /** Simple mode: show only the company profile/logo form (no backup/printers). */
  simpleProfileOnly?: boolean
}

/** Shape of a JSON backup file (exported or imported). */
interface BackupData {
  version?: string
  exportDate?: string
  type?: 'full' | 'menu' | 'inventory' | 'invoices'
  restaurantProfile?: Record<string, unknown>
  profile?: BusinessProfile
  menuProducts?: unknown[]
  inventory?: unknown[]
  invoices?: unknown[]
  orders?: unknown[]
  tables?: unknown[]
  staff?: unknown[]
}

const defaultProfile: BusinessProfile = {
  companyName: '',
  restaurantType: '',
  phone: '',
  address: '',
  currency: 'PKR',
  logo: '',
  ownerName: 'Admin',
  staffPin: '1234',
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPLETE OFFICIAL CHEESE BAR DATASET (MENU, DEALS, EXTRAS, INVENTORY & RECIPES)
// ─────────────────────────────────────────────────────────────────────────────
export function SettingsPage(props: SettingsPageProps) {
  const {
    businessProfile,
    profile,
    onUpdateProfile,
    onSaveProfile,
    setBusinessProfile,
    setProfile,
    menuProducts = [],
    inventory = [],
    invoices = [],
    orders = [],
    tables = [],
    staff = [],
    onRestoreBackup,
    notify,
    simpleProfileOnly,
  } = props

  // Safe notify wrapper — prop may be undefined.
  const notifySafe = (message: string) => {
    if (typeof notify === 'function') {
      notify(message)
    }
  }

  const [activeTab, setActiveTab] = useState<'profile' | 'backup_restore' | 'printers'>(
    simpleProfileOnly ? 'profile' : 'backup_restore'
  )
  // In simple/company-only mode, always pin to the profile tab.
  if (simpleProfileOnly && activeTab !== 'profile') {
    setActiveTab('profile')
  }
  const [formData, setFormData] = useState<BusinessProfile>(() => {
    const initial = businessProfile || profile || {}
    return {
      ...defaultProfile,
      ...initial,
    }
  })

  // ─── Printers & Network settings ─────────────────────────────────────────
  const [serverIp, setServerIp] = useState(() => localStorage.getItem('phoenix_server_ip') || '')
  const [counterPrinterIp, setCounterPrinterIp] = useState(() => localStorage.getItem('phoenix_printer_counter_ip') || '')
  const [kitchenPrinterIp, setKitchenPrinterIp] = useState(() => localStorage.getItem('phoenix_printer_kitchen_ip') || '')
  const [thermalPaper, setThermalPaper] = useState<'80mm' | '58mm'>(() => {
    const saved = localStorage.getItem('phoenix_thermal_paper')
    return saved === '58mm' ? '58mm' : '80mm'
  })
  const [printerSaved, setPrinterSaved] = useState(false)

  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { getProfile, saveProfile, saveMenu, saveInventory } = usePhoenixSync()

  // Hydrate the form from the shared profile (overrides prop defaults).
  useEffect(() => {
    getProfile().then((shared) => {
      setFormData((prev) => ({
        ...defaultProfile,
        ...prev,
        ...shared,
      }))
    })
  }, [getProfile])

  const [savedSuccess, setSavedSuccess] = useState(false)
  const [backupType, setBackupType] = useState<'full' | 'menu' | 'inventory' | 'invoices'>('full')
  const [restoreFile, setRestoreFile] = useState<File | null>(null)
  const [restorePreview, setRestorePreview] = useState<BackupData | null>(null)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [restoreSuccess, setRestoreSuccess] = useState(false)
  const [storageUsed, setStorageUsed] = useState('0 KB')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

  // Read a company logo image as a data URL for the invoice/receipt header.
  const readLogo = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      notifySafe('Please choose an image file for the logo')
      return
    }
    if (file.size > 2_000_000) {
      notifySafe('Logo must be smaller than 2 MB')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setFormData({ ...formData, logo: String(reader.result) })
    }
    reader.readAsDataURL(file)
  }

  const notifyProfileUpdate = (updated: BusinessProfile) => {
    const updateFn = onUpdateProfile || onSaveProfile || setBusinessProfile || setProfile
    if (typeof updateFn === 'function') {
      try {
        updateFn(updated)
      } catch (err) {
        console.warn('Parent profile update callback failed:', err)
      }
    }
    try {
      writeStorage(STORAGE_KEYS.PROFILE, updated, STORAGE_KEYS.PROFILE_LEGACY)
    } catch (e) {
      console.warn('Failed to save profile to localStorage:', e)
    }
    // Also persist through the sync layer so other terminals receive it.
    try {
      saveProfile(updated)
    } catch (e) {
      console.warn('Failed to sync profile via Phoenix sync:', e)
    }
  }

  // Sync form data when the upstream profile changes. Render-phase state
  // adjustment (tracked via state, not a ref) to avoid both setState-in-effect
  // and refs-during-render, while preserving any in-progress user edits for
  // fields not present in incoming.
  const incomingProfile = businessProfile || profile
  const [incomingTracked, setIncomingTracked] = useState<{ obj: unknown } | null>(null)
  if (incomingProfile && incomingTracked?.obj !== incomingProfile) {
    setIncomingTracked({ obj: incomingProfile })
    setFormData((prev) => ({
      ...defaultProfile,
      ...prev,
      ...incomingProfile,
    }))
  }

  // Storage usage meter: recomputed during render (render-phase state
  // adjustment) to avoid a synchronous setState-in-effect.
  const storageBytes = getStorageBytes()
  const [trackedBytes, setTrackedBytes] = useState<number | null>(null)
  if (trackedBytes !== storageBytes) {
    setTrackedBytes(storageBytes)
    setStorageUsed(storageBytes < 0 ? 'N/A' : `${(storageBytes / 1024).toFixed(1)} KB`)
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    notifyProfileUpdate(formData)
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 3000)
  }

  // Persist printer & network settings to localStorage.
  const handleSavePrinters = () => {
    try {
      if (serverIp.trim()) {
        localStorage.setItem('phoenix_server_ip', serverIp.trim())
      } else {
        localStorage.removeItem('phoenix_server_ip')
      }
      if (counterPrinterIp.trim()) {
        localStorage.setItem('phoenix_printer_counter_ip', counterPrinterIp.trim())
      } else {
        localStorage.removeItem('phoenix_printer_counter_ip')
      }
      if (kitchenPrinterIp.trim()) {
        localStorage.setItem('phoenix_printer_kitchen_ip', kitchenPrinterIp.trim())
      } else {
        localStorage.removeItem('phoenix_printer_kitchen_ip')
      }
      localStorage.setItem('phoenix_thermal_paper', thermalPaper)
    } catch (e) {
      console.warn('Failed to save printer settings:', e)
    }
    setPrinterSaved(true)
    setTimeout(() => setPrinterSaved(false), 3000)
  }

  // Send a test slip to the counter thermal printer (dual-mode).
  const handleTestPrint = async () => {
    const testHtml = `
      <div class="text-center" style="text-align:center;font-family:'Courier New',monospace;">
        <div style="font-size:14px;font-weight:bold;">PHOENIX RESTRO POS</div>
        <div style="font-size:10px;">THERMAL PRINTER TEST</div>
        <div style="border-top:1px dashed #000;margin:6px 0;"></div>
        <div style="display:flex;justify-content:space-between;">
          <span>Server:</span><span>${serverIp.trim() || 'auto'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span>Counter Printer:</span><span>${counterPrinterIp.trim() || 'unset'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span>Kitchen Printer:</span><span>${kitchenPrinterIp.trim() || 'unset'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span>Paper Width:</span><span>${thermalPaper}</span>
        </div>
        <div style="border-top:1px dashed #000;margin:6px 0;"></div>
        <div style="text-align:center;font-size:10px;">If this slip printed, your thermal printer is working.</div>
      </div>
    `
    try {
      const result = await dualPrintThermal(testHtml, thermalPaper, 'counter')
      if (result.printed) {
        notifySafe(`Test print sent to thermal printer (${result.mode})`)
      } else {
        notifySafe('Test print failed — check printer connection and settings.')
      }
    } catch (e) {
      console.error('Test print error:', e)
      notifySafe('Test print failed — check printer connection and settings.')
    }
  }

  // Generate selective or full JSON backup
  const handleDownloadBackup = () => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const companyClean = (formData.companyName || 'phoenix_restaurant').toLowerCase().replace(/\s+/g, '_')

    let exportData: BackupData = {
      version: '3.0.0',
      exportDate: new Date().toISOString(),
      type: backupType,
      restaurantProfile: {
        name: formData.companyName || '',
        phone: formData.phone || '',
        address: formData.address || '',
        currency: formData.currency || 'PKR',
        restaurantType: formData.restaurantType || '',
        ownerName: formData.ownerName || '',
      },
    }

    const filename = `phoenix_${companyClean}_${backupType}_${timestamp}.json`

    if (backupType === 'full') {
      exportData = {
        ...exportData,
        menuProducts,
        inventory,
        invoices,
        orders,
        tables,
        staff,
      }
    } else if (backupType === 'menu') {
      exportData = {
        ...exportData,
        menuProducts,
      }
    } else if (backupType === 'inventory') {
      exportData = {
        ...exportData,
        inventory,
      }
    } else if (backupType === 'invoices') {
      exportData = {
        ...exportData,
        invoices,
      }
    }

    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(exportData, null, 2))}`
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', jsonString)
    downloadAnchor.setAttribute('download', filename)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
  }

  // Parse uploaded JSON file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null)
    setRestoreSuccess(false)
    const file = e.target.files?.[0]
    if (!file) return

    setRestoreFile(file)
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string)
        if (
          !parsed.menuProducts &&
          !parsed.inventory &&
          !parsed.invoices &&
          !parsed.restaurantProfile &&
          !parsed.profile &&
          !Array.isArray(parsed)
        ) {
          throw new Error('Unrecognized format: JSON must contain menuProducts, inventory, or profile.')
        }
        setRestorePreview(parsed)
      } catch (err) {
        setRestoreError(err instanceof Error ? err.message : 'Invalid JSON format')
        setRestorePreview(null)
      }
    }
    reader.readAsText(file)
  }

  // Execute restore safely
  const handleConfirmRestore = () => {
    if (!restorePreview) return

    try {
      const mode = restorePreview.type || backupType

      // 1. Profile
      if (restorePreview.restaurantProfile || restorePreview.profile) {
        const prof = (restorePreview.restaurantProfile || restorePreview.profile) as Record<string, unknown>
        const updated: BusinessProfile = {
          ...formData,
          companyName: String(prof.name ?? prof.companyName ?? formData.companyName ?? ''),
          phone: String(prof.phone ?? prof.whatsapp ?? formData.phone ?? ''),
          address:
            [prof.address, prof.city].filter(Boolean).join(', ') || formData.address || '',
          currency: String(prof.currency ?? formData.currency ?? 'PKR'),
          restaurantType: String(prof.restaurantType ?? formData.restaurantType ?? ''),
        }
        setFormData(updated)
        notifyProfileUpdate(updated)
      }

      // 2. Hydrate datasets through the shared storage layer (normalized)
      if (Array.isArray(restorePreview.menuProducts) && (mode === 'full' || mode === 'menu')) {
        const menu = restorePreview.menuProducts.map((p, i) => normalizeProduct(p, i))
        writeStorage(STORAGE_KEYS.MENU, menu, STORAGE_KEYS.MENU_LEGACY)
        // Persist to the server too, so the imported menu survives sync / other devices.
        if (typeof saveMenu === 'function' && menu.length > 0) {
          saveMenu(menu)
        }
      }
      if (Array.isArray(restorePreview.inventory) && (mode === 'full' || mode === 'inventory')) {
        const stock = restorePreview.inventory.map((it, i) => normalizeStockItem(it, i))
        writeStorage(STORAGE_KEYS.INVENTORY, stock, STORAGE_KEYS.INVENTORY_LEGACY)
        if (typeof saveInventory === 'function' && stock.length > 0) {
          saveInventory(stock)
        }
      }
      if (Array.isArray(restorePreview.invoices) && (mode === 'full' || mode === 'invoices')) {
        writeStorage(STORAGE_KEYS.INVOICES, restorePreview.invoices, STORAGE_KEYS.INVOICES_LEGACY)
      }
      if (Array.isArray(restorePreview.tables) && mode === 'full') {
        writeStorage(STORAGE_KEYS.TABLES, restorePreview.tables, STORAGE_KEYS.TABLES_LEGACY)
      }
      if (Array.isArray(restorePreview.orders) && mode === 'full') {
        writeStorage(STORAGE_KEYS.ORDERS, restorePreview.orders, STORAGE_KEYS.ORDERS_LEGACY)
      }
      if (Array.isArray(restorePreview.staff) && mode === 'full') {
        writeStorage(STORAGE_KEYS.STAFF, restorePreview.staff, STORAGE_KEYS.STAFF_LEGACY)
      }

      // 3. Parent callback
      if (typeof onRestoreBackup === 'function') {
        onRestoreBackup(restorePreview, mode)
      }

      // 4. Global events
      window.dispatchEvent(new CustomEvent('phoenix:database-updated', { detail: { type: mode } }))
      window.dispatchEvent(new Event('storage'))

      setRestoreSuccess(true)
      setTimeout(() => {
        setRestoreSuccess(false)
        setRestorePreview(null)
        setRestoreFile(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
        window.location.reload()
      }, 1200)
    } catch (err) {
      setRestoreError('Failed to restore dataset: ' + (err instanceof Error ? err.message : String(err)))
    }
  }

  return (
    <div className="flex h-full flex-col bg-[#f4f7f5] text-[#172624]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dce5e1] bg-white px-8 py-5 shadow-sm">
        <div>
          <h1 className="text-xl font-black tracking-tight text-[#172624]">
            {simpleProfileOnly ? 'Company Profile' : 'Company Settings &amp; Backup'}
          </h1>
          <p className="mt-0.5 text-xs text-[#61766f]">
            {simpleProfileOnly
              ? 'Business identity and invoice logo.'
              : 'Manage restaurant business identity, tax rates, receipt branding, and JSON backups.'}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-[#eef3f0] p-1.5">
          <button
            onClick={() => setActiveTab('profile')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === 'profile' ? 'bg-[#173b35] text-white shadow-sm' : 'text-[#5a716a] hover:text-[#172624]'
            }`}
          >
            Restaurant Profile
          </button>
          {!simpleProfileOnly && (
            <>
              <button
                onClick={() => setActiveTab('backup_restore')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  activeTab === 'backup_restore'
                    ? 'bg-[#173b35] text-white shadow-sm'
                    : 'text-[#5a716a] hover:text-[#172624]'
                }`}
              >
                JSON Backup &amp; Restore
              </button>
              <button
                onClick={() => setActiveTab('printers')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  activeTab === 'printers'
                    ? 'bg-[#173b35] text-white shadow-sm'
                    : 'text-[#5a716a] hover:text-[#172624]'
                }`}
              >
                Printers &amp; Network
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* TAB 1: PROFILE */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-sm font-black uppercase tracking-wider text-[#173b35]">
                  Business Identification
                </h2>

                <div className="mb-5 flex items-center gap-4 rounded-2xl border border-[#dce5e1] bg-[#fafcfb] p-4">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="group grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#d5e0db] bg-white text-[#8b9c97] transition hover:border-[#f18f62]"
                  >
                    {formData.logo ? (
                      <img
                        src={formData.logo}
                        alt="Company logo preview"
                        className="h-full w-full object-contain p-2"
                      />
                    ) : (
                      <span className="text-center">
                        <ImagePlus size={22} className="mx-auto text-[#ec6428]" />
                        <span className="mt-2 block text-[8px] font-bold">LOGO</span>
                      </span>
                    )}
                  </button>
                  <div className="flex-1">
                    <p className="text-[11px] font-extrabold text-[#172624]">Company logo</p>
                    <p className="mt-1 text-[9px] leading-4 text-[#7d918a]">
                      PNG, JPG, WEBP, or SVG. Maximum 2 MB. Shown on invoices & receipts.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="flex items-center gap-2 rounded-lg bg-[#173b35] px-3 py-2 text-[8px] font-extrabold text-white"
                      >
                        <Upload size={12} />
                        Upload logo
                      </button>
                      {formData.logo && (
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, logo: '' })}
                          className="rounded-lg border border-[#dce5e1] px-3 py-2 text-[8px] font-bold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      readLogo(f)
                      if (logoInputRef.current) logoInputRef.current.value = ''
                    }}
                  />
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">
                      Restaurant / Brand Name
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <Building2 size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.companyName || ''}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                        placeholder="e.g. Cheese Bar"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Phone / WhatsApp</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <Phone size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.phone || ''}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full bg-transparent text-xs font-semibold text-[#172624] outline-none"
                        placeholder="e.g. 091-3092236 / 0370-9140408"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Full Address</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <MapPin size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.address || ''}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className="w-full bg-transparent text-xs font-semibold text-[#172624] outline-none"
                        placeholder="e.g. Arbab Complex, in front of ICMS School, Warsak Road, Peshawar"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Currency Code</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <DollarSign size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.currency || 'PKR'}
                        onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                        className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                        placeholder="e.g. PKR, USD, EUR"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Restaurant Format</label>
                    <select
                      value={formData.restaurantType || 'Fast Food & Pizza Bar'}
                      onChange={(e) => setFormData({ ...formData, restaurantType: e.target.value })}
                      className="w-full rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5 text-xs font-bold text-[#172624] outline-none"
                    >
                      <option>Fast Food &amp; Pizza Bar</option>
                      <option>Cafe</option>
                      <option>Full-service Restaurant</option>
                      <option>Cloud Kitchen</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                {savedSuccess ? (
                  <span className="flex items-center gap-2 text-xs font-bold text-[#2e8a5b]">
                    <Check size={16} /> Changes saved successfully!
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-xl bg-[#f36b2b] px-6 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
                >
                  <Save size={15} /> Save Business Profile
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: BACKUP & RESTORE */}
          {activeTab === 'backup_restore' && (
            <div className="space-y-6">
              {/* Storage Stats Banner */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">Menu Items &amp; Deals</p>
                  <p className="mt-1 text-2xl font-black text-[#172624]">{menuProducts.length}</p>
                </div>
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">Inventory Ingredients</p>
                  <p className="mt-1 text-2xl font-black text-[#172624]">{inventory.length}</p>
                </div>
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">Archived Invoices</p>
                  <p className="mt-1 text-2xl font-black text-[#172624]">{invoices.length}</p>
                </div>
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">DB Storage Used</p>
                  <p className="mt-1 text-2xl font-black text-[#173b35]">{storageUsed}</p>
                </div>
              </div>

              {/* Export Panel */}
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#173b35]">
                      Export Custom JSON Backup
                    </h2>
                    <p className="text-xs text-[#61766f]">
                      Download a structured JSON file of your current live database.
                    </p>
                  </div>
                  <Database size={20} className="text-[#f36b2b]" />
                </div>

                <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {([
                    { id: 'full', label: 'Full System Backup', icon: HardDrive, desc: 'Menu, Stock, Invoices, Settings' },
                    { id: 'menu', label: 'Menu & Deals Only', icon: UtensilsCrossed, desc: 'Categories, variants, combos' },
                    { id: 'inventory', label: 'Inventory Only', icon: Layers, desc: 'Ingredients, units, purchase cost' },
                    { id: 'invoices', label: 'Invoices Only', icon: Receipt, desc: 'Past receipts & tender logs' },
                  ] as { id: 'full' | 'menu' | 'inventory' | 'invoices'; label: string; icon: typeof HardDrive; desc: string }[]).map((opt) => {
                    const Icon = opt.icon
                    const isSelected = backupType === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBackupType(opt.id)}
                        className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[#f36b2b] bg-[#fff8f5] shadow-sm'
                            : 'border-[#dce5e1] bg-[#fcfdfd] hover:border-[#adc1ba]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Icon size={16} className={isSelected ? 'text-[#f36b2b]' : 'text-[#61766f]'} />
                          {isSelected && <Check size={14} className="text-[#f36b2b]" />}
                        </div>
                        <p className="mt-2 text-xs font-black text-[#172624]">{opt.label}</p>
                        <p className="mt-0.5 text-[9px] text-[#718780]">{opt.desc}</p>
                      </button>
                    )
                  })}
                </div>

                <button
                  onClick={handleDownloadBackup}
                  className="flex items-center gap-2 rounded-xl bg-[#173b35] px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[#102b26]"
                >
                  <Download size={14} /> Download {backupType.toUpperCase()} JSON Backup
                </button>
              </div>

              {/* Import Panel */}
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#173b35]">
                      Restore / Import JSON File
                    </h2>
                    <p className="text-xs text-[#61766f]">
                      Upload a Phoenix JSON database or package slice.
                    </p>
                  </div>
                  <Upload size={20} className="text-[#329062]" />
                </div>

                <div className="rounded-xl border border-dashed border-[#ccdcd5] bg-[#f8faf9] p-5 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-white px-4 py-2 text-xs font-bold text-[#172624] shadow-sm hover:bg-[#f0f4f2]"
                  >
                    <Upload size={14} className="text-[#f36b2b]" /> Choose JSON File
                  </button>
                  <p className="mt-2 text-[10px] text-[#788e87]">
                    {restoreFile
                      ? `Selected: ${restoreFile.name}`
                      : 'Supports full backups, menu-only packages, or inventory files.'}
                  </p>
                </div>

                {restoreError && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#f2c2b6] bg-[#fff5f2] p-3 text-xs font-bold text-[#c24621]">
                    <AlertTriangle size={16} />
                    <span>{restoreError}</span>
                  </div>
                )}

                {restorePreview && (
                  <div className="mt-4 space-y-3 rounded-xl border border-[#d6e5de] bg-[#f2f8f5] p-4 text-xs">
                    <p className="font-black text-[#173b35]">JSON Package Summary:</p>
                    <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Restaurant:</span>
                        <p className="font-bold text-[#172624]">
                          {String(restorePreview.restaurantProfile?.name ?? '') ||
                            restorePreview.profile?.companyName ||
                            'N/A'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Menu Items &amp; Deals:</span>
                        <p className="font-bold text-[#172624]">
                          {restorePreview.menuProducts?.length || 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Inventory Items:</span>
                        <p className="font-bold text-[#172624]">
                          {restorePreview.inventory?.length || 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Invoices:</span>
                        <p className="font-bold text-[#172624]">{restorePreview.invoices?.length || 0}</p>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        onClick={handleConfirmRestore}
                        className="flex items-center gap-2 rounded-xl bg-[#2e8a5b] px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-[#247049]"
                      >
                        <Check size={14} /> Confirm &amp; Restore Data
                      </button>
                    </div>
                  </div>
                )}

                {restoreSuccess && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#b2e2ca] bg-[#eafaf1] p-3 text-xs font-bold text-[#237048]">
                    <Check size={16} /> Database restored successfully! Reloading components...
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PRINTERS & NETWORK */}
          {activeTab === 'printers' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-sm font-black uppercase tracking-wider text-[#173b35]">
                  Phoenix Sync Server
                </h2>
                <p className="mb-4 text-xs font-semibold text-[#536c65]">
                  Enter the LAN IP address of the machine running <code>server.py</code> (Port 9000). All terminals on the network use this to sync orders, invoices, and realtime events.
                </p>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Server IP / Host</label>
                  <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                    <Server size={16} className="text-[#8ba099]" />
                    <input
                      type="text"
                      value={serverIp}
                      onChange={(e) => { setServerIp(e.target.value); setPrinterSaved(false) }}
                      className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                      placeholder="e.g. 192.168.1.100"
                    />
                  </div>
                  <p className="mt-1 text-[10px] font-medium text-[#8ba099]">Leave blank to use auto-detected same-origin (Port 9000).</p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-sm font-black uppercase tracking-wider text-[#173b35]">
                  Thermal Printers (ESC/POS — Port 9100)
                </h2>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Counter / Customer Receipt Printer</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <Printer size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={counterPrinterIp}
                        onChange={(e) => { setCounterPrinterIp(e.target.value); setPrinterSaved(false) }}
                        className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                        placeholder="e.g. 192.168.1.50"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Kitchen / KOT Printer</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <Printer size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={kitchenPrinterIp}
                        onChange={(e) => { setKitchenPrinterIp(e.target.value); setPrinterSaved(false) }}
                        className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                        placeholder="e.g. 192.168.1.51"
                      />
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-[10px] font-medium text-[#8ba099]">
                  Direct ESC/POS printing is attempted first; if the printer is unreachable the app automatically falls back to the on-screen print preview.
                </p>
              </div>

              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-sm font-black uppercase tracking-wider text-[#173b35]">
                  Receipt Paper Width
                </h2>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setThermalPaper('80mm'); setPrinterSaved(false) }}
                    className={`flex-1 rounded-xl border-2 px-4 py-3 text-xs font-black transition ${
                      thermalPaper === '80mm'
                        ? 'border-[#2e8a5b] bg-[#eafaf1] text-[#237048]'
                        : 'border-[#dce5e1] bg-white text-[#5a716a] hover:border-[#8ba099]'
                    }`}
                  >
                    80mm Standard
                  </button>
                  <button
                    onClick={() => { setThermalPaper('58mm'); setPrinterSaved(false) }}
                    className={`flex-1 rounded-xl border-2 px-4 py-3 text-xs font-black transition ${
                      thermalPaper === '58mm'
                        ? 'border-[#2e8a5b] bg-[#eafaf1] text-[#237048]'
                        : 'border-[#dce5e1] bg-white text-[#5a716a] hover:border-[#8ba099]'
                    }`}
                  >
                    58mm Compact
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                {printerSaved ? (
                  <span className="flex items-center gap-2 text-xs font-bold text-[#2e8a5b]">
                    <Check size={16} /> Printer &amp; network settings saved!
                  </span>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={handleTestPrint}
                    className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-white px-4 py-2.5 text-xs font-black text-[#173b35] shadow-sm transition hover:bg-[#f0f5f3]"
                  >
                    <Printer size={14} /> Test Print
                  </button>
                  <button
                    onClick={handleSavePrinters}
                    className="flex items-center gap-2 rounded-xl bg-[#f36b2b] px-6 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
                  >
                    <Save size={15} /> Save Settings
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default SettingsPage