import { useEffect, useMemo, useState, useCallback } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  Check,
  KeyRound,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
  Users,
  X
} from 'lucide-react'
import type { Page, StaffMember, StaffRole } from '../lib/data'
import { usePhoenixSync } from '../lib/sync'
import { Field, StatCard } from '../components/UI'

const roleDefaults: Record<StaffRole, Page[]> = {
  Admin: ['pos', 'tables', 'kitchen', 'inventory', 'reports', 'expenses', 'staff', 'shifts', 'invoices'],
  Cashier: ['pos', 'tables', 'reports', 'shifts', 'invoices'],
  Waiter: ['pos', 'tables', 'kitchen'],
  Kitchen: ['kitchen'],
  Inventory: ['inventory', 'expenses']
}

const pageLabels: Record<Page, string> = {
  pos: 'POS Terminal',
  tables: 'Tables & Seating',
  kitchen: 'Kitchen (KOT)',
  inventory: 'Inventory & Menu',
  reports: 'Reports & Analytics',
  expenses: 'Expenses',
  staff: 'Staff & Team',
  shifts: 'Shifts & Register',
  invoices: 'Invoices & Receipts',
  settings: 'Settings',
}

const roleColors: Record<StaffRole, string> = {
  Admin: 'bg-[#173b35] text-white',
  Cashier: 'bg-[#fff0e8] text-[#d65c25]',
  Waiter: 'bg-[#edf1ff] text-[#5368ad]',
  Kitchen: 'bg-[#fff5df] text-[#a46d15]',
  Inventory: 'bg-[#e8f6ed] text-[#28845a]'
}

const avatarColorOptions = [
  'bg-[#173b35] text-white',
  'bg-[#fff0e8] text-[#d65c25]',
  'bg-[#edf1ff] text-[#5368ad]',
  'bg-[#fff5df] text-[#a46d15]',
  'bg-[#e8f6ed] text-[#28845a]',
  'bg-[#fde2e4] text-[#c9184a]',
  'bg-[#e2ece9] text-[#2c6e49]',
  'bg-[#ede0d4] text-[#7f4f24]'
]

interface StaffPageProps {
  staff: StaffMember[]
  setStaff: Dispatch<SetStateAction<StaffMember[]>>
  activeStaffId: number | string
  onSwitch: (staff: StaffMember) => void
  notify: (message: string) => void
}

export function StaffPage({
  staff,
  setStaff,
  activeStaffId,
  onSwitch,
  notify
}: StaffPageProps) {
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('All')

  const activeCount = useMemo(() => staff.filter(m => m.active).length, [staff])
  const adminCount = useMemo(() => staff.filter(m => m.role === 'Admin' && m.active).length, [staff])

  const filteredStaff = useMemo(() => {
    return staff.filter(member => {
      const matchesSearch =
        member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        member.role.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesRole = selectedRoleFilter === 'All' || member.role === selectedRoleFilter
      return matchesSearch && matchesRole
    })
  }, [staff, searchQuery, selectedRoleFilter])

  const handleSave = (memberData: StaffMember) => {
    if (editing) {
      // Safety check: Prevent deactivating the last active Admin
      if (editing.role === 'Admin' && memberData.role !== 'Admin' && adminCount <= 1) {
        notify('At least one active Admin account is required.')
        return
      }
      setStaff(current => current.map(item => (item.id === memberData.id ? memberData : item)))
      notify(`${memberData.name} profile updated`)
    } else {
      const nextId =
        staff.length > 0
          ? Math.max(...staff.map(item => item.id).filter(id => typeof id === 'number'), 0) + 1
          : 1
      const newMember: StaffMember = {
        ...memberData,
        id: nextId
      }
      setStaff(current => [...current, newMember])
      notify(`${newMember.name} added to the team`)
    }
    setShowAdd(false)
    setEditing(null)
  }

  const handleDelete = (member: StaffMember) => {
    if (member.role === 'Admin' && adminCount <= 1) {
      notify('Cannot delete the last remaining Administrator account.')
      return
    }
    if (confirm(`Remove staff member ${member.name}? This action cannot be undone.`)) {
      setStaff(current => current.filter(item => item.id !== member.id))
      notify(`Staff account for ${member.name} deleted`)
    }
  }

  const handleToggleActive = (member: StaffMember) => {
    if (member.role === 'Admin' && member.active && adminCount <= 1) {
      notify('Cannot disable the only active Administrator account.')
      return
    }
    setStaff(current =>
      current.map(item => (item.id === member.id ? { ...item, active: !item.active } : item))
    )
    notify(`${member.name} account is now ${!member.active ? 'Active' : 'Disabled'}`)
  }

  return (
    <div className="space-y-5">
      {/* Overview Stat Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Team Members"
          value={String(staff.length)}
          meta={`${activeCount} active user accounts`}
          tone="blue"
        />
        <StatCard
          icon={UserCheck}
          label="Admins & Managers"
          value={String(adminCount)}
          meta="Full system permissions"
          tone="green"
        />
        <StatCard
          icon={KeyRound}
          label="PIN Security"
          value="4–6 Digits"
          meta="Quick profile terminal switch"
          tone="orange"
        />
        <StatCard
          icon={ShieldCheck}
          label="Role Profiles"
          value={`${Object.keys(roleDefaults).length} Presets`}
          meta="Page-level access control"
          tone="red"
        />
      </div>

      {/* Main Staff Roster & Permission Container */}
      <section className="overflow-hidden rounded-[22px] border border-[#dfe6e2] bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-[#e8eeeb] p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.14em] text-[#ec6428]">Access Control</p>
            <h2 className="mt-1 text-base font-black text-[#173b35]">Staff Modes & Page Permissions</h2>
            <p className="mt-0.5 text-[9px] text-[#879994]">
              Each staff role is restricted to permitted views for cashier, kitchen, and management duties.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setEditing(null)
                setShowAdd(true)
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#f36b2b] px-4 py-2.5 text-[9px] font-extrabold text-white shadow-sm transition hover:bg-[#e0591b]"
            >
              <Plus size={14} />
              Add Staff Member
            </button>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 border-b border-[#edf1ef] bg-[#fafcfb] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#81948f]" />
            <input
              type="text"
              placeholder="Search team member by name or role..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-[#dfe6e2] bg-white py-2 pl-9 pr-3 text-xs font-semibold text-[#173b35] outline-none placeholder:text-[#a0adaa] focus:border-[#173b35]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto text-[9px] font-bold">
            {['All', ...Object.keys(roleDefaults)].map(role => (
              <button
                key={role}
                onClick={() => setSelectedRoleFilter(role)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  selectedRoleFilter === role
                    ? 'bg-[#173b35] text-white shadow-xs'
                    : 'bg-white text-[#627871] border border-[#dfe6e2] hover:bg-[#f0f4f2]'
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        {/* Staff Member Cards */}
        <div className="grid gap-4 bg-[#f7f9f8] p-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredStaff.map(member => (
            <article
              key={member.id}
              className={`flex flex-col justify-between rounded-[20px] border bg-white p-4 transition shadow-xs ${
                member.id === activeStaffId
                  ? 'border-[#f09268] ring-2 ring-[#f36b2b]/10'
                  : 'border-[#dfe6e2] hover:border-[#b8ccc4]'
              }`}
            >
              <div>
                <div className="flex items-start gap-3">
                  <span
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xs font-black shadow-xs ${
                      member.color || 'bg-[#173b35] text-white'
                    }`}
                  >
                    {member.name
                      .split(' ')
                      .map(word => word[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-xs font-black text-[#173b35]">{member.name}</h3>
                          {member.id === activeStaffId && (
                            <span className="rounded-full bg-[#e8f6ed] px-2 py-0.5 text-[7px] font-black text-[#28845a]">
                              CURRENT
                            </span>
                          )}
                        </div>
                        <span
                          className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-wider ${
                            roleColors[member.role] || 'bg-[#f0f4f2] text-[#647a74]'
                          }`}
                        >
                          {member.role}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditing(member)
                            setShowAdd(true)
                          }}
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[#f0f4f2] text-[#627871] hover:bg-[#e2eae6]"
                          title="Edit Permissions & PIN"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          onClick={() => handleDelete(member)}
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[#fff0ed] text-[#d45243] hover:bg-[#ffd9d4]"
                          title="Delete Account"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Page Badges */}
                <div className="mt-4">
                  <p className="mb-1.5 text-[7px] font-extrabold uppercase tracking-wider text-[#81948f]">
                    Permitted Pages ({member.permissions.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {member.permissions.map(permission => (
                      <span
                        key={permission}
                        className="rounded-md bg-[#f1f5f3] px-2 py-0.5 text-[7px] font-bold text-[#516b64]"
                      >
                        {pageLabels[permission] || permission}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card Footer Actions */}
              <div className="mt-4 flex items-center justify-between border-t border-[#edf1ef] pt-3">
                <button
                  onClick={() => handleToggleActive(member)}
                  className={`flex items-center gap-1.5 text-[8px] font-bold transition ${
                    member.active ? 'text-[#319064] hover:opacity-80' : 'text-[#a0adaa] hover:text-[#627871]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      member.active ? 'bg-[#43b779]' : 'bg-[#a9b5b1]'
                    }`}
                  />
                  {member.active ? 'Active Account' : 'Account Disabled'}
                </button>

                {member.id !== activeStaffId && member.active && (
                  <button
                    onClick={() => onSwitch(member)}
                    className="flex items-center gap-1.5 rounded-lg bg-[#173b35] px-3 py-1.5 text-[8px] font-extrabold text-white shadow-xs transition hover:bg-[#204e46]"
                  >
                    <KeyRound size={11} />
                    Enter Mode
                  </button>
                )}
              </div>
            </article>
          ))}

          {!filteredStaff.length && (
            <div className="col-span-full py-12 text-center text-xs font-semibold text-[#81948f]">
              No staff members found matching your search.
            </div>
          )}
        </div>
      </section>

      {/* Add / Edit Staff Modal */}
      {showAdd && (
        <StaffModal
          member={editing}
          onClose={() => {
            setShowAdd(false)
            setEditing(null)
          }}
          onSave={handleSave}
        />
      )}
    </div>
  )
}

/**
 * Numeric Touch Keypad PIN Verification Modal
 */
export function StaffPinModal({
  member,
  onClose,
  onSuccess
}: {
  member: StaffMember
  onClose: () => void
  onSuccess: () => void
}) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')

  const { verifyPin } = usePhoenixSync()

  const submit = useCallback(async () => {
    if (pin === member.pin) {
      onSuccess()
      return
    }
    // Fallback: verify the PIN against the synced staff database.
    try {
      const res = await verifyPin(pin)
      if (res.success) {
        onSuccess()
        return
      }
    } catch {
      /* fall through to error */
    }
    setPin('')
    setError('Incorrect security PIN. Please try again.')
  }, [pin, member.pin, onSuccess, verifyPin])

  // Support physical keyboard typing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        if (pin.length < 6) setPin(prev => prev + e.key)
      } else if (e.key === 'Backspace') {
        setPin(prev => prev.slice(0, -1))
      } else if (e.key === 'Enter') {
        submit()
      } else if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pin, member.pin, submit, onClose])

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-[#0b1c19]/65 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-sm rounded-[26px] bg-white p-6 text-center shadow-2xl">
        <button
          onClick={onClose}
          className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#627871] hover:bg-[#e4ece8]"
        >
          <X size={14} />
        </button>

        <span
          className={`mx-auto mt-1 grid h-16 w-16 place-items-center rounded-2xl text-lg font-black shadow-sm ${
            member.color || 'bg-[#173b35] text-white'
          }`}
        >
          {member.name
            .split(' ')
            .map(word => word[0])
            .join('')
            .slice(0, 2)
            .toUpperCase()}
        </span>

        <h2 className="mt-3 text-lg font-black text-[#173b35]">Enter {member.name.split(' ')[0]}’s PIN</h2>
        <p className="mt-0.5 text-[9px] text-[#81948f]">
          Switching to {member.role} mode • {member.permissions.length} permitted views
        </p>

        {/* PIN Indicator Dots */}
        <div className="mx-auto mt-4 flex max-w-56 justify-center gap-2">
          {Array.from({ length: Math.max(4, member.pin.length) }).map((_, index) => (
            <span
              key={index}
              className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                index < pin.length ? 'bg-[#f36b2b] scale-110 shadow-xs' : 'bg-[#dfe6e2]'
              }`}
            />
          ))}
        </div>

        {/* Numeric Keypad */}
        <div className="mx-auto mt-5 grid max-w-64 grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map(key => (
            <button
              key={key}
              onClick={() => {
                if (key === '⌫') {
                  setPin(current => current.slice(0, -1))
                } else if (key === '✓') {
                  submit()
                } else {
                  if (pin.length < 6) setPin(current => current + key)
                }
              }}
              className={`grid h-12 place-items-center rounded-xl text-sm font-black transition active:scale-95 ${
                key === '✓'
                  ? 'bg-[#173b35] text-white hover:bg-[#204e46]'
                  : key === '⌫'
                  ? 'bg-[#f2f5f3] text-[#d45243] hover:bg-[#e8eeeb]'
                  : 'bg-[#f2f5f3] text-[#173b35] hover:bg-[#e8eeeb]'
              }`}
            >
              {key}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-3 rounded-xl bg-[#fff0ed] px-3 py-2 text-[8px] font-bold text-[#d45243] animate-in fade-in">
            {error}
          </p>
        )}

        <p className="mt-4 text-[7px] text-[#9aa9a5]">
          Terminal access attempts are audited in the shift activity log.
        </p>
      </div>
    </div>
  )
}

/**
 * Staff Member Form / Permissions Editor Modal
 */
function StaffModal({
  member,
  onClose,
  onSave
}: {
  member: StaffMember | null
  onClose: () => void
  onSave: (member: StaffMember) => void
}) {
  const [form, setForm] = useState<StaffMember>(
    member || {
      id: 0,
      name: '',
      role: 'Cashier',
      pin: '',
      active: true,
      permissions: roleDefaults.Cashier,
      color: 'bg-[#fff0e8] text-[#d65c25]'
    }
  )

  const changeRole = (role: StaffRole) => {
    setForm(current => ({
      ...current,
      role,
      permissions: roleDefaults[role],
      color:
        role === 'Admin'
          ? 'bg-[#173b35] text-white'
          : role === 'Kitchen'
          ? 'bg-[#fff5df] text-[#a46d15]'
          : role === 'Inventory'
          ? 'bg-[#e8f6ed] text-[#28845a]'
          : role === 'Waiter'
          ? 'bg-[#edf1ff] text-[#5368ad]'
          : 'bg-[#fff0e8] text-[#d65c25]'
    }))
  }

  const togglePermission = (page: Page) => {
    setForm(current => ({
      ...current,
      permissions: current.permissions.includes(page)
        ? current.permissions.filter(item => item !== page)
        : [...current.permissions, page]
    }))
  }

  const selectAllPermissions = () => {
    setForm(current => ({
      ...current,
      permissions: Object.keys(pageLabels) as Page[]
    }))
  }

  const clearAllPermissions = () => {
    setForm(current => ({
      ...current,
      permissions: ['pos']
    }))
  }

  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-[#0b1c19]/55 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[24px] bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#ec6428]">Staff Access</p>
            <h2 className="mt-1 text-lg font-black text-[#173b35]">
              {member ? 'Edit Team Member Profile' : 'Add New Team Member'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-[#f0f4f2] text-[#627871] hover:bg-[#e4ece8]"
          >
            <X size={14} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Full Name"
            value={form.name}
            onChange={value => setForm(current => ({ ...current, name: value }))}
            wide
          />

          <label>
            <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Role Preset</span>
            <select
              value={form.role}
              onChange={event => changeRole(event.target.value as StaffRole)}
              className="w-full rounded-xl border border-[#dfe6e2] bg-white px-3 py-2.5 text-xs font-bold text-[#173b35] outline-none"
            >
              {Object.keys(roleDefaults).map(role => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>

          <Field
            label="Staff PIN (4-6 Digits)"
            type="password"
            value={form.pin}
            onChange={value => setForm(current => ({ ...current, pin: value.replace(/\D/g, '').slice(0, 6) }))}
          />
        </div>

        {/* Color Badge Selector */}
        <div className="mt-4">
          <span className="mb-1.5 block text-[9px] font-bold text-[#657b75]">Avatar Theme Badge</span>
          <div className="flex flex-wrap gap-2">
            {avatarColorOptions.map(colorClass => (
              <button
                type="button"
                key={colorClass}
                onClick={() => setForm(current => ({ ...current, color: colorClass }))}
                className={`grid h-8 w-8 place-items-center rounded-xl text-xs font-black shadow-xs transition ${colorClass} ${
                  form.color === colorClass ? 'ring-2 ring-[#ec6428] ring-offset-2' : 'opacity-80 hover:opacity-100'
                }`}
              >
                {form.name ? form.name.charAt(0).toUpperCase() : 'P'}
              </button>
            ))}
          </div>
        </div>

        {/* Permissions Grid */}
        <div className="mt-5 border-t border-[#edf1ef] pt-4">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-extrabold text-[#536c65]">Page Permissions ({form.permissions.length})</p>
            <div className="flex gap-2 text-[8px] font-bold">
              <button type="button" onClick={selectAllPermissions} className="text-[#28845a] hover:underline">
                Grant All
              </button>
              <span className="text-[#dfe6e2]">•</span>
              <button type="button" onClick={clearAllPermissions} className="text-[#81948f] hover:underline">
                Reset
              </button>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.entries(pageLabels).map(([page, label]) => {
              const enabled = form.permissions.includes(page as Page)
              return (
                <button
                  type="button"
                  key={page}
                  onClick={() => togglePermission(page as Page)}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-[8px] font-bold transition ${
                    enabled
                      ? 'border-[#66b98c] bg-[#eef8f2] text-[#287f57]'
                      : 'border-[#dfe6e2] text-[#80928d] hover:bg-[#f8faf9]'
                  }`}
                >
                  <span
                    className={`grid h-4 w-4 shrink-0 place-items-center rounded-md ${
                      enabled ? 'bg-[#45ad76] text-white' : 'bg-[#edf1ef]'
                    }`}
                  >
                    {enabled && <Check size={10} />}
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <button
          disabled={!form.name.trim() || !/^\d{4,6}$/.test(form.pin) || !form.permissions.length}
          onClick={() => onSave(form)}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#173b35] py-3 text-[10px] font-extrabold text-white shadow-sm transition hover:bg-[#204e46] disabled:opacity-35"
        >
          <UserRound size={14} />
          {member ? 'Save Profile Changes' : 'Create Staff Profile'}
        </button>
      </div>
    </div>
  )
}

export default StaffPage