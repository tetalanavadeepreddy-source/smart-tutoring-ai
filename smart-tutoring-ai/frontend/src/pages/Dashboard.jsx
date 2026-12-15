import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Brain, CalendarDays, CalendarClock, Clock3, Leaf, MessageSquareText, Target, TrendingUp } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { Alert, Card, PageHeader, Spinner, fmtDate, fmtMin } from '../components/ui'

const quick = [
  { to: '/timetable', title: 'Create Timetable', text: 'Plan your syllabus day by day.', icon: CalendarDays, color: 'from-indigo-500 to-blue-500' },
  { to: '/explanator', title: 'AI Explanator', text: 'Understand answers from your notes.', icon: MessageSquareText, color: 'from-violet-500 to-fuchsia-500' },
  { to: '/quiz', title: 'Prediction & Quiz', text: 'Practice likely questions.', icon: Brain, color: 'from-blue-500 to-cyan-500' },
  { to: '/stress', title: 'Stress Relief', text: 'Check in and unwind.', icon: Leaf, color: 'from-emerald-500 to-teal-500' },
]

export default function Dashboard() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    api.get('/dashboard').then((r) => setD(r.data)).catch((e) => setErr(errMsg(e)))
  }, [])

  if (err) return <Alert>{err}</Alert>
  if (!d) return <Spinner text="Loading your dashboard..." />

  const stats = [
    { label: 'Upcoming exam', icon: CalendarClock, value: d.exam_date ? fmtDate(d.exam_date) : 'Not set',
      sub: d.days_left != null ? (d.days_left >= 0 ? `${d.days_left} days left` : 'Date has passed') : 'Set it in Profile' },
    { label: 'Daily study target', icon: Target, value: `${d.daily_target_hours} h`, sub: 'per day' },
    { label: 'Studied today', icon: Clock3, value: `${d.completed_hours_today} h`, sub: `of ${d.daily_target_hours} h target` },
    { label: 'Syllabus complete', icon: TrendingUp, value: `${d.syllabus_completion}%`, sub: d.has_timetable ? 'from your timetable' : 'Create a timetable' },
  ]

  return (
    <>
      <PageHeader title={`Hello, ${d.name.split(' ')[0] || 'Student'}`} subtitle="Here is where your preparation stands today." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, icon: Icon, value, sub }) => (
          <Card key={label}>
            <div className="flex items-center justify-between text-sm text-slate-500">{label}<Icon className="h-4 w-4 text-indigo-500" /></div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">{value}</div>
            <div className="text-xs text-slate-500">{sub}</div>
          </Card>
        ))}
      </div>

      <Card className="mt-4">
        <div className="mb-2 flex justify-between text-sm font-semibold"><span>Syllabus completion</span><span>{d.syllabus_completion}%</span></div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${d.syllabus_completion}%` }} />
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 font-bold">Study hours, last 7 days</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={d.chart}>
                <defs>
                  <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.5} /><stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b855" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} unit="h" />
                <Tooltip />
                <Area type="monotone" dataKey="hours" stroke="#6366f1" strokeWidth={2.5} fill="url(#g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 font-bold">Still to do today</h2>
          {d.pending_today.length === 0 ? (
            <p className="text-sm text-slate-500">{d.has_timetable ? 'Nothing pending for today. Nice work.' : 'Create a timetable to see daily tasks.'}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {d.pending_today.map((it) => (
                <li key={it.id} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                  <div className="font-semibold">{it.topic}</div>
                  <div className="text-xs text-slate-500">{it.start} - {it.end} · {fmtMin(it.minutes)}</div>
                </li>
              ))}
            </ul>
          )}
          <Link to="/timetable" className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline">Open timetable</Link>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 font-bold">Quick access</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quick.map(({ to, title, text, icon: Icon, color }) => (
          <Link key={to} to={to} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className={`mb-3 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${color} text-white`}><Icon className="h-5 w-5" /></div>
            <div className="font-bold">{title}</div>
            <div className="text-sm text-slate-500">{text}</div>
          </Link>
        ))}
      </div>

      <Card className="mt-8">
        <h2 className="mb-3 font-bold">Recent activity</h2>
        {d.recent_activities.length === 0 ? (
          <p className="text-sm text-slate-500">Your activity will show up here.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {d.recent_activities.map((a, i) => (
              <li key={i} className="flex justify-between gap-4 py-2.5">
                <span>{a.text}</span>
                <span className="shrink-0 text-xs text-slate-500">{new Date(a.created * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
