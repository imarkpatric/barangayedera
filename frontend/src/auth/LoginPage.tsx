import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertCircle, Eye, EyeOff, User, Landmark, FileSpreadsheet, ShieldCheck } from 'lucide-react'
import { login } from './session'

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Magandang Umaga'
  if (hour < 18) return 'Magandang Hapon'
  return 'Magandang Gabi'
}

export default function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [greeting] = useState(getGreeting)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#09131C] text-slate-100 lg:flex-row">
      {/* ── Left: Full-bleed civic showcase (no floating void) ── */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/10 lg:flex lg:w-[52%] lg:p-14">
        {/* Background artwork + dark vignette */}
        <img
          src="/edera_login.webp"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-20 saturate-75"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09131C] via-[#09131C]/70 to-[#0C1D2B]/80"
          aria-hidden="true"
        />

        {/* Top brand lockup */}
        <div className="relative z-10 flex items-center gap-3.5">
          <img
            src="/icon-logo.webp"
            alt="Barangay Edera Seal"
            className="size-16 rounded-full border border-amber-300/40 bg-white/95 p-0.5 object-contain shadow-md"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-semibold tracking-tight text-white">
                BLGU EDERA
              </span>
              <span className="rounded border border-amber-300/30 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                v1.0.1
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Barangay Edera · Basilisa, Dinagat Islands · Region XIII
            </p>
          </div>
        </div>

        {/* Hero statement */}
        <div className="relative z-10 max-w-lg space-y-4">
          <p className="font-display text-xs font-semibold tracking-[0.22em] text-amber-300 uppercase">
            {greeting}
          </p>
          <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-white">
            Local governance &amp; public finance, unified.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300/90">
            Manage resident records, document queues, appropriations, disbursements, fund sources,
            and income accounts with audit-ready clarity.
          </p>
        </div>

        {/* Grounded module strip */}
        <div className="relative z-10 grid grid-cols-3 gap-3 border-t border-white/10 pt-6 text-xs">
          <div className="flex items-start gap-2.5">
            <Landmark className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-medium text-white">Budget &amp; Funds</p>
              <p className="text-[11px] text-slate-400">COA-aligned tracking</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-medium text-white">Income Accounts</p>
              <p className="text-[11px] text-slate-400">Live revenue ledger</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-medium text-white">Audit Trail</p>
              <p className="text-[11px] text-slate-400">Role-gated access</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right: Clean sign-in column ── */}
      <div className="flex flex-1 flex-col justify-between px-6 py-8 lg:px-14 lg:py-12">
        {/* Mobile header */}
        <div className="flex items-center gap-3 lg:hidden">
          <img
            src="/standard-logo.webp"
            alt="Barangay Edera Seal"
            className="size-10 rounded-full border border-amber-300/40 bg-white/95 p-0.5 object-contain"
          />
          <div>
            <p className="font-display text-base font-semibold text-white">EderaOS</p>
            <p className="text-[11px] text-slate-400">Barangay Edera · Dinagat Islands</p>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-[380px] py-8">
          <div className="mb-7">
            <p className="font-display text-xs font-semibold tracking-[0.18em] text-amber-300 uppercase lg:hidden">
              {greeting}
            </p>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Sign in
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Use your authorized barangay account to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-medium text-slate-300">
                Email address
              </label>
              <div className="relative">
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@edera.gov.ph"
                  autoComplete="email"
                  className="h-11 w-full rounded-lg border border-white/15 bg-[#10202E] px-3.5 pr-10 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/20"
                />
                <User className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="h-11 w-full rounded-lg border border-white/15 bg-[#10202E] px-3.5 pr-10 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-300" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 h-11 w-full rounded-lg bg-amber-400 font-display text-sm font-semibold text-slate-950 transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="size-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                  Signing in...
                </span>
              ) : (
                'Sign in'
              )}
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-500">
          <span>Authorized personnel only</span>
          <div className="flex items-center gap-2">
            <a
              href="https://github.com/rodneydelacruz/barangayos/blob/main/docs/PRIVACY_NOTICE.md"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-slate-300"
            >
              Privacy Notice
            </a>
            <span>·</span>
            <a
              href="https://github.com/rodneydelacruz/barangayos/blob/main/docs/TERMS_OF_USE.md"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-slate-300"
            >
              Terms of Use
            </a>
            <span>·</span>
            <a
              href="https://github.com/rodneydelacruz/barangayos/blob/main/docs/DATA_PROCESSING_AGREEMENT.md"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-slate-300"
            >
              DPA
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}