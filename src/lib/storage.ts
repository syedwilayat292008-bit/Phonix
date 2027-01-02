// ─── Unified Storage Keys ────────────────────────────────────────────────────
// Single source of truth for every localStorage key used by the app.
// Each entity keeps a *_LEGACY key so data written by older builds is
// transparently migrated to the canonical key on first read.

export const STORAGE_KEYS = {
  PROFILE: 'phoenix_profile',
  PROFILE_LEGACY: 'phoenix-business-profile',
  SETTINGS: 'phoenix_register_settings',
  SETTINGS_LEGACY: 'phoenix-register-settings',
  MENU: 'phoenix_menu_products',
  MENU_LEGACY: 'phoenix-live-menu-products',
  ORDERS: 'phoenix_orders',
  ORDERS_LEGACY: 'phoenix-live-orders',
  INVENTORY: 'phoenix_inventory',
  INVENTORY_LEGACY: 'phoenix-live-stock',
  INVOICES: 'phoenix_invoices',
  INVOICES_LEGACY: 'phoenix-invoices',
  STAFF: 'phoenix_staff',
  STAFF_LEGACY: 'phoenix-live-staff',
  TABLES: 'phoenix_tables',
  TABLES_LEGACY: 'phoenix-live-tables',
  SHIFT_OPEN: 'phoenix_shift_open',
  SHIFT_OPEN_LEGACY: 'phoenix-shift-open',
  SHIFT_HISTORY: 'phoenix_shift_history',
  SHIFT_HISTORY_LEGACY: 'phoenix-shift-history',
  ACTIVE_SESSION: 'phoenix_active_session',
  ACTIVE_SESSION_LEGACY: 'phoenix-active-session',
  NOTIFICATIONS: 'phoenix_read_notifications',
  NOTIFICATIONS_LEGACY: 'phoenix-read-notifications',
  RECIPES: 'phoenix_recipe_mappings',
  EXPENSES: 'phoenix_expenses',
  SUPPLIERS: 'phoenix_suppliers',
  SUPPLIER_PAYMENTS: 'phoenix_supplier_payments',
  CASH_MOVEMENTS: 'phoenix_live_cash_movements',
  RESERVATIONS: 'phoenix_live_reservations',
  APP_MODE: 'phoenix_app_mode',
} as const

// ─── Storage Helpers with Loop Prevention ─────────────────────────────────────

export function readStorage<T>(primaryKey: string, fallback: T, secondaryKey?: string): T {
  try {
    const rawPrimary = localStorage.getItem(primaryKey)
    if (rawPrimary !== null && rawPrimary !== 'undefined') {
      return JSON.parse(rawPrimary) as T
    }
    if (secondaryKey) {
      const rawSecondary = localStorage.getItem(secondaryKey)
      if (rawSecondary !== null && rawSecondary !== 'undefined') {
        return JSON.parse(rawSecondary) as T
      }
    }
    return fallback
  } catch {
    return fallback
  }
}

/**
 * Writes to the canonical key and mirrors to the legacy key for backward
 * compatibility. Skips the write (and the sync event) when nothing changed,
 * which protects the multi-tab sync loop.
 */
export function writeStorage<T>(primaryKey: string, value: T, secondaryKey?: string): boolean {
  try {
    const serialized = JSON.stringify(value)
    const existing = localStorage.getItem(primaryKey)
    if (existing === serialized) {
      return false
    }
    localStorage.setItem(primaryKey, serialized)
    if (secondaryKey) {
      localStorage.setItem(secondaryKey, serialized)
    }
    window.dispatchEvent(
      new CustomEvent('phoenix:database-updated', { detail: { key: primaryKey } })
    )
    return true
  } catch {
    return false
  }
}

/**
 * Total bytes currently held in localStorage (UTF-16, 2 bytes per char,
 * counting key + value). Returns -1 when storage is unavailable/unreadable.
 * Kept as an opaque helper so call sites stay render-safe for the purity lint.
 */
export function getStorageBytes(): number {
  try {
    let total = 0
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key) {
        const val = localStorage.getItem(key) || ''
        total += (val.length + key.length) * 2
      }
    }
    return total
  } catch {
    return -1
  }
}
