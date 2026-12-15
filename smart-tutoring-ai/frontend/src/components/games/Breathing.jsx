import { useEffect, useRef, useState } from 'react'
import { Button } from '../ui'

const PHASES = [
  { name: 'Breathe in', sec: 4, scale: 1.0 },
  { name: 'Hold', sec: 4, scale: 1.0 },
  { name: 'Breathe out', sec: 6, scale: 0.55 },
]
const ROUNDS = 4

export default function Breathing({ onFinish }) {
  const [state, setState] = useState({ running: false, round: 0, phase: 0, done: false })
  const t0 = useRef(0)

  useEffect(() => {
    if (!state.running) return
    const p = PHASES[state.phase]
    const t = setTimeout(() => {
      const nextPhase = state.phase + 1
      if (nextPhase < PHASES.length) return setState({ ...state, phase: nextPhase })
      if (state.round + 1 < ROUNDS) return setState({ ...state, round: state.round + 1, phase: 0 })
      setState({ running: false, round: ROUNDS, phase: 0, done: true })
      onFinish({ score: ROUNDS * 10, time: Math.round((Date.now() - t0.current) / 1000) })
    }, p.sec * 1000)
    return () => clearTimeout(t)
  }, [state])

  const p = PHASES[state.phase]
  const big = state.running ? p.scale : 0.55
  const dur = state.running ? (state.phase === 1 ? 0 : p.sec) : 0.6

  return (
    <div className="text-center">
      <div className="mx-auto grid h-64 w-64 place-items-center">
        <div className="grid h-60 w-60 place-items-center rounded-full bg-gradient-to-br from-sky-300 via-indigo-300 to-violet-300 text-slate-900 shadow-lg"
          style={{ transform: `scale(${big})`, transition: `transform ${dur}s ease-in-out` }}>
          <span className="px-6 text-lg font-bold" style={{ transform: `scale(${1 / big})`, transition: `transform ${dur}s ease-in-out` }}>
            {state.done ? 'Well done' : state.running ? p.name : 'Ready?'}
          </span>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-500" aria-live="polite">
        {state.done ? `You finished ${ROUNDS} slow breaths. Saved.` : state.running ? `Breath ${state.round + 1} of ${ROUNDS}` : 'Breathe in for 4, hold for 4, breathe out for 6.'}
      </p>
      <div className="mt-4">
        <Button disabled={state.running} onClick={() => { t0.current = Date.now(); setState({ running: true, round: 0, phase: 0, done: false }) }}>
          {state.done ? 'Breathe again' : 'Start'}
        </Button>
      </div>
    </div>
  )
}
