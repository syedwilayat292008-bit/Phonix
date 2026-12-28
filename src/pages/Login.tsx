// src/pages/Login.tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, Delete, Flame, Lock, ShieldCheck, User, Users } from 'lucide-react'
import type { BusinessProfile, StaffMember } from '../lib/data'
import { usePhoenixSync } from '../lib/sync'

interface LoginProps {
  business: BusinessProfile
  staff: StaffMember[]
  onLogin: (member: StaffMember) => void
}

export function LoginPage({ business, staff, onLogin }: LoginProps) {
  // ─── Phoenix sync connection ───────────────────────────────────────────────
  const { verifyPin } = usePhoenixSync()
  const [pin, setPin]             = useState('')
  const [error, setError]         = useState('')
  const [shake, setShake]         = useState(false)
  const [success, setSuccess]     = useState<StaffMember | null>(null)
  const [mode, setMode]           = useState<'manager' | 'staff'>('manager')
  const [showHint, setShowHint]   = useState(false)
  const [attempts, setAttempts]   = useState(0)
  const [locked, setLocked]       = useState(false)
  const [lockTimer, setLockTimer] = useState(0)
  const intervalRef               = useRef<ReturnType<typeof setInterval> | null>(null)
  const inputRef                  = useRef<HTMLInputElement>(null)

  const maxLength    = mode === 'manager' ? 5 : 4
  const maxAttempts  = 5
  const lockDuration = 30 // seconds

  // Focus hidden input on mount and mode change
  useEffect(() => { inputRef.current?.focus() }, [mode])

  // Reset the lock countdown when the locked state flips to true, without
  // calling setState synchronously inside the effect (render-time adjust).
  const [prevLocked, setPrevLocked] = useState(false)
  if (locked && !prevLocked) {
    setPrevLocked(true)
    setLockTimer(lockDuration)
  } else if (!locked && prevLocked) {
    setPrevLocked(false)
  }

  // Lock countdown
  useEffect(() => {
    if (!locked) return
    intervalRef.current = setInterval(() => {
      setLockTimer(prev => {
        if (prev <= 1) {
          clearInterval(intervalRef.current!)
          setLocked(false)
          setAttempts(0)
          setError('')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [locked])

  const handleDigit = useCallback((digit: string) => {
    if (locked) return
    if (success) return
    setError('')
    setPin(prev => {
      if (prev.length >= maxLength) return prev
      return prev + digit
    })
  }, [locked, success, maxLength])

  const handleBackspace = useCallback(() => {
    if (locked || success) return
    setError('')
    setPin(prev => prev.slice(0, -1))
  }, [locked, success])

  const handleClear = useCallback(() => {
    if (locked || success) return
    setPin('')
    setError('')
  }, [locked, success])

  const authenticate = useCallback(async () => {
    if (locked || !pin.length) return

    if (mode === 'manager') {
      // Manager: match the onboarding PIN (5 digits) against Admin staff
      const admins = staff.filter(m => m.role === 'Admin' && m.active)
      const matched = admins.find(m => m.pin === pin)

      if (matched) {
        setSuccess(matched)
        setError('')
        setTimeout(() => onLogin(matched), 600)
        return
      }
    } else {
      // Staff: match 4-digit PIN against non-admin active staff
      const members = staff.filter(m => m.role !== 'Admin' && m.active)
      const matched = members.find(m => m.pin === pin)

      if (matched) {
        setSuccess(matched)
        setError('')
        setTimeout(() => onLogin(matched), 600)
        return
      }
    }

    // Fallback: verify the PIN against the synced staff database.
    try {
      const res = await verifyPin(pin)
      if (res.success && res.user) {
        const user = res.user as StaffMember
        setSuccess(user)
        setError('')
        setTimeout(() => onLogin(user), 600)
        return
      }
    } catch {
      /* fall through to failed-attempt handling below */
    }

    // Failed
    const newAttempts = attempts + 1
    setAttempts(newAttempts)
    setPin('')
    setShake(true)
    setTimeout(() => setShake(false), 500)

    if (newAttempts >= maxAttempts) {
      setLocked(true)
      setError(`Too many failed attempts. Locked for ${lockDuration}s.`)
    } else {
      setError(`Invalid PIN. ${maxAttempts - newAttempts} attempt${maxAttempts - newAttempts !== 1 ? 's' : ''} remaining.`)
    }
  }, [pin, mode, staff, attempts, locked, onLogin, verifyPin])

  // Auto-submit when PIN reaches full length
  useEffect(() => {
    if (pin.length === maxLength) {
      const timer = setTimeout(authenticate, 150)
      return () => clearTimeout(timer)
    }
  }, [pin, maxLength, authenticate])

  // Keyboard input
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') handleDigit(e.key)
      else if (e.key === 'Backspace') handleBackspace()
      else if (e.key === 'Escape') handleClear()
      else if (e.key === 'Enter') authenticate()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleDigit, handleBackspace, handleClear, authenticate])

  const activeStaffCount = staff.filter(m => m.role !== 'Admin' && m.active).length
  const now = new Date()
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const dateStr = new Intl.DateTimeFormat(undefined, {
    weekday: 'long', day: 'numeric', month: 'long',
  }).format(now)

  return (
    <div className="fixed inset-0 z-[100] flex select-none">

      {/* ── Left panel: branding ─────────────────────────────────────────── */}
      <div className="hidden w-[420px] flex-col justify-between bg-[#102825] p-10 text-white lg:flex">
        <div>
          {/* Logo */}
          <div className="flex items-center gap-3">
            {business.logo ? (
              <img
                src={business.logo}
                alt={`${business.companyName} logo`}
                className="h-12 w-12 rounded-2xl bg-white object-contain p-1"
              />
            ) : (
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f36b2b] shadow-[0_10px_30px_rgba(243,107,43,.35)]">
                <Flame size={26} fill="currentColor" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-black tracking-tight">{business.companyName}</h1>
              <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-white/40">
                {business.restaurantType}
              </p>
            </div>
          </div>

          <div className="mt-16">
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-white/30">
              Point of Sale System
            </p>
            <h2 className="mt-3 text-[28px] font-black leading-tight tracking-tight">
              Staff<br />Authentication
            </h2>
            <p className="mt-4 max-w-[260px] text-[11px] leading-5 text-white/50">
              Enter your personal PIN to access the workspace. Manager accounts use a 5-digit PIN. Staff accounts use a 4-digit PIN.
            </p>
          </div>
        </div>

        {/* Time / date */}
        <div>
          <p className="text-[42px] font-black tracking-tight text-white/80">{timeStr}</p>
          <p className="mt-1 text-[11px] font-semibold text-white/35">{dateStr}</p>
          <div className="mt-6 flex gap-3">
            <div className="rounded-xl border border-white/8 bg-white/5 px-3 py-2">
              <p className="text-[8px] font-bold uppercase text-white/35">Register</p>
              <p className="mt-0.5 text-[11px] font-bold">{business.companyName}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/5 px-3 py-2">
              <p className="text-[8px] font-bold uppercase text-white/35">Staff</p>
              <p className="mt-0.5 text-[11px] font-bold">
                {staff.filter(m => m.active).length} active
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right panel: PIN entry ───────────────────────────────────────── */}
      <div className="flex flex-1 flex-col items-center justify-center bg-[#f3f6f4] p-6">
        <div className="w-full max-w-[360px]">

          {/* Mobile logo */}
          <div className="mb-8 flex items-center justify-center gap-2 lg:hidden">
            {business.logo ? (
              <img src={business.logo} alt="" className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
            ) : (
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#f36b2b]">
                <Flame size={20} fill="currentColor" className="text-white" />
              </div>
            )}
            <span className="text-[15px] font-black text-[#142824]">{business.companyName}</span>
          </div>

          {/* Mode selector */}
          <div className="mb-6 flex rounded-2xl bg-[#e5ece8] p-1.5">
            <button
              onClick={() => { setMode('manager'); setPin(''); setError(''); setShowHint(false) }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[11px] font-extrabold transition ${
                mode === 'manager'
                  ? 'bg-white text-[#173b35] shadow-md'
                  : 'text-[#7a908a]'
              }`}
            >
              <ShieldCheck size={15} />
              Manager
            </button>
            <button
              onClick={() => {
                if (activeStaffCount === 0) return
                setMode('staff'); setPin(''); setError(''); setShowHint(false)
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[11px] font-extrabold transition ${
                mode === 'staff'
                  ? 'bg-white text-[#173b35] shadow-md'
                  : activeStaffCount === 0
                    ? 'cursor-not-allowed text-[#b6c3be]'
                    : 'text-[#7a908a]'
              }`}
            >
              <Users size={15} />
              Staff
              {activeStaffCount > 0 && (
                <span className="rounded-full bg-[#d4ddd8] px-1.5 py-0.5 text-[8px]">
                  {activeStaffCount}
                </span>
              )}
            </button>
          </div>

          {/* PIN card */}
          <div
            className={`rounded-[24px] border border-[#dfe6e2] bg-white p-6 shadow-xl shadow-black/[.03] transition-transform ${
              shake ? 'animate-[shake_0.4s_ease-in-out]' : ''
            }`}
          >
            {/* Header */}
            <div className="mb-6 text-center">
              <div className={`mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl ${
                success
                  ? 'bg-[#e2f7eb] text-[#2d9360]'
                  : locked
                    ? 'bg-[#ffeae6] text-[#d95343]'
                    : mode === 'manager'
                      ? 'bg-[#fff1e8] text-[#d65c25]'
                      : 'bg-[#eaf0f5] text-[#4b6fa8]'
              }`}>
                {success ? (
                  <User size={24} />
                ) : locked ? (
                  <Lock size={24} />
                ) : mode === 'manager' ? (
                  <ShieldCheck size={24} />
                ) : (
                  <Users size={24} />
                )}
              </div>
              <h3 className="text-sm font-black text-[#142824]">
                {success
                  ? `Welcome, ${success.name}`
                  : locked
                    ? `Locked (${lockTimer}s)`
                    : mode === 'manager'
                      ? 'Manager Sign In'
                      : 'Staff Sign In'}
              </h3>
              <p className="mt-1 text-[9px] text-[#879994]">
                {success
                  ? `Entering ${success.role} workspace...`
                  : locked
                    ? 'Too many incorrect attempts'
                    : `Enter your ${maxLength}-digit PIN`}
              </p>
            </div>

            {/* PIN dots */}
            <div className="mb-6 flex justify-center gap-3">
              {Array.from({ length: maxLength }).map((_, i) => {
                const filled = i < pin.length
                return (
                  <div
                    key={i}
                    className={`h-4 w-4 rounded-full border-2 transition-all duration-150 ${
                      success
                        ? 'border-[#2d9360] bg-[#2d9360]'
                        : error && pin.length === 0
                          ? 'border-[#d95343]'
                          : filled
                            ? 'border-[#173b35] bg-[#173b35] scale-110'
                            : 'border-[#cbd6d1] bg-transparent'
                    }`}
                  />
                )
              })}
            </div>

            {/* Error display */}
            {error && (
              <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#fff0ed] px-3 py-2.5">
                <AlertCircle size={13} className="shrink-0 text-[#d95343]" />
                <p className="text-[9px] font-bold text-[#c44a3a]">{error}</p>
              </div>
            )}

            {/* Hidden real input for mobile keyboard fallback */}
            <input
              ref={inputRef}
              type="tel"
              inputMode="numeric"
              maxLength={maxLength}
              value={pin}
              onChange={e => {
                const val = e.target.value.replace(/\D/g, '').slice(0, maxLength)
                if (!locked && !success) setPin(val)
              }}
              className="sr-only"
              aria-label="PIN input"
              autoComplete="off"
            />

            {/* Numpad */}
            <div className="grid grid-cols-3 gap-2">
              {['1','2','3','4','5','6','7','8','9'].map(d => (
                <button
                  key={d}
                  onClick={() => handleDigit(d)}
                  disabled={locked || !!success}
                  className="grid h-14 place-items-center rounded-xl border border-[#e8eeeb] bg-[#f8faf9] text-lg font-black text-[#233934] transition hover:bg-[#edf3ef] hover:border-[#cddad4] active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  {d}
                </button>
              ))}

              {/* Bottom row: clear, 0, backspace */}
              <button
                onClick={handleClear}
                disabled={locked || !!success}
                className="grid h-14 place-items-center rounded-xl text-[9px] font-bold text-[#879994] transition hover:bg-[#edf3ef] active:scale-95 disabled:opacity-30"
              >
                Clear
              </button>
              <button
                onClick={() => handleDigit('0')}
                disabled={locked || !!success}
                className="grid h-14 place-items-center rounded-xl border border-[#e8eeeb] bg-[#f8faf9] text-lg font-black text-[#233934] transition hover:bg-[#edf3ef] hover:border-[#cddad4] active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                0
              </button>
              <button
                onClick={handleBackspace}
                disabled={locked || !!success}
                className="grid h-14 place-items-center rounded-xl text-[#879994] transition hover:bg-[#edf3ef] active:scale-95 disabled:opacity-30"
              >
                <Delete size={18} />
              </button>
            </div>

            {/* Manual submit (if auto-submit was interrupted) */}
            <button
              onClick={authenticate}
              disabled={pin.length !== maxLength || locked || !!success}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#173b35] py-3.5 text-[11px] font-extrabold text-white transition hover:bg-[#1e4d44] disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ArrowRight size={15} />
              Sign in
            </button>
          </div>

          {/* PIN hint toggle */}
          <div className="mt-4 text-center">
            <button
              onClick={() => setShowHint(!showHint)}
              className="text-[9px] font-bold text-[#879994] hover:text-[#5a706a]"
            >
              {showHint ? 'Hide PIN info' : 'Forgot your PIN?'}
            </button>
            {showHint && (
              <div className="mt-2 rounded-xl border border-[#dfe6e2] bg-white p-3 text-left text-[9px] text-[#667c76]">
                {mode === 'manager' ? (
                  <p>
                    Manager PINs are <b>5 digits</b> and were set during business onboarding.
                    Contact the account owner to retrieve or reset it from
                    <b> Register settings</b>.
                  </p>
                ) : (
                  <p>
                    Staff PINs are <b>4 digits</b> and are managed in the
                    <b> Staff &amp; Access</b> page. Ask your manager to check or reset your PIN.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Active staff list (staff mode only) */}
          {mode === 'staff' && activeStaffCount > 0 && (
            <div className="mt-4 rounded-xl border border-[#dfe6e2] bg-white p-3">
              <p className="mb-2 text-[8px] font-bold uppercase tracking-wider text-[#94a39f]">
                Active staff members
              </p>
              <div className="space-y-1">
                {staff
                  .filter(m => m.role !== 'Admin' && m.active)
                  .map(m => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-[10px] hover:bg-[#f5f8f6]"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`grid h-7 w-7 place-items-center rounded-full text-[9px] font-bold ${m.color}`}>
                          {m.name.split(' ').map(w => w[0]).join('').slice(0, 2)}
                        </span>
                        <span className="font-bold text-[#233934]">{m.name}</span>
                      </div>
                      <span className="text-[8px] text-[#879994]">{m.role}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Shake animation */}
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0) }
          20%      { transform: translateX(-8px) }
          40%      { transform: translateX(8px) }
          60%      { transform: translateX(-6px) }
          80%      { transform: translateX(6px) }
        }
      `}</style>
    </div>
  )
}