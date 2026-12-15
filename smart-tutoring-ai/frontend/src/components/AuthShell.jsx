import { Sparkles, CalendarDays, MessageSquareText, Brain, Leaf } from 'lucide-react'

const points = [
  [CalendarDays, 'A timetable that fits your exam date'],
  [MessageSquareText, 'Answers explained from your own notes'],
  [Brain, 'Practice questions and timed quizzes'],
  [Leaf, 'Calm tools for exam stress'],
]

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5 text-lg font-extrabold">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15"><Sparkles className="h-5 w-5" /></div>
          Smart Tutoring AI
        </div>
        <div>
          <h2 className="max-w-md text-4xl font-extrabold leading-tight">Finish your syllabus before exam day.</h2>
          <ul className="mt-8 space-y-4">
            {points.map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3 text-indigo-50">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/15"><Icon className="h-[18px] w-[18px]" /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-indigo-200">Built for students preparing for semester, board and competitive exams.</p>
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-white/10" />
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          <p className="mb-6 mt-1.5 text-sm text-slate-500">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
