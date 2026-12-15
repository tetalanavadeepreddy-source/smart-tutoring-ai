import { Loader2, UploadCloud, AlertCircle, CheckCircle2, Info } from 'lucide-react'

export const Card = ({ className = '', children }) => (
  <div className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}>
    {children}
  </div>
)

export function Button({ variant = 'primary', loading = false, className = '', children, ...p }) {
  const styles = {
    primary: 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-500 hover:to-violet-500 shadow-sm',
    secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
    ghost: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
    danger: 'bg-rose-600 text-white hover:bg-rose-500',
  }
  return (
    <button
      {...p}
      disabled={loading || p.disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

export const Spinner = ({ text }) => (
  <div className="flex items-center justify-center gap-3 py-10 text-sm text-slate-500">
    <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
    {text}
  </div>
)

export function Alert({ type = 'error', children }) {
  if (!children) return null
  const s = {
    error: ['border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200', AlertCircle],
    success: ['border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200', CheckCircle2],
    warning: ['border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200', AlertCircle],
    info: ['border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200', Info],
  }[type]
  const Icon = s[1]
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-xl border px-4 py-3 text-sm ${s[0]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h1>
      {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
    </div>
    <div className="flex gap-2">{children}</div>
  </div>
)

export function FileDrop({ accept, file, onFile, hint, label = 'Choose a file' }) {
  return (
    <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 px-4 py-6 text-center transition hover:border-indigo-400 dark:border-indigo-900 dark:bg-indigo-950/20">
      <UploadCloud className="h-6 w-6 text-indigo-500" />
      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{file ? file.name : label}</span>
      <span className="text-xs text-slate-500">{hint}</span>
      <input type="file" accept={accept} className="sr-only" onChange={(e) => onFile(e.target.files?.[0] || null)} />
    </label>
  )
}

export const fmtDate = (iso) =>
  new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

export const fmtMin = (m) => `${Math.floor(m / 60)}h ${m % 60}m`
