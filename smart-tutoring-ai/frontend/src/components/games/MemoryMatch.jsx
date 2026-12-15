import { useEffect, useRef, useState } from 'react'
import { Button } from '../ui'

const ICONS = ['🌿', '📚', '☀️', '🌊', '🎧', '🍎', '⭐', '🦋']
const deal = () => [...ICONS, ...ICONS].map((v, i) => ({ id: i, v })).sort(() => Math.random() - 0.5)

export default function MemoryMatch({ onFinish }) {
  const [cards, setCards] = useState(deal)
  const [open, setOpen] = useState([])
  const [matched, setMatched] = useState([])
  const [moves, setMoves] = useState(0)
  const [secs, setSecs] = useState(0)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(null)
  const t0 = useRef(0)

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setSecs(Math.round((Date.now() - t0.current) / 1000)), 500)
    return () => clearInterval(t)
  }, [running])

  const flip = (c) => {
    if (open.length === 2 || open.includes(c.id) || matched.includes(c.id) || done) return
    if (!running) { t0.current = Date.now(); setRunning(true) }
    const next = [...open, c.id]
    setOpen(next)
    if (next.length === 2) {
      setMoves((m) => m + 1)
      const [a, b] = next.map((id) => cards.find((x) => x.id === id))
      if (a.v === b.v) {
        const m = [...matched, a.id, b.id]
        setMatched(m); setOpen([])
        if (m.length === cards.length) {
          const time = Math.round((Date.now() - t0.current) / 1000); setRunning(false)
          const score = Math.max(10, 1000 - (moves + 1) * 20 - time * 5)
          setDone({ score, time }); onFinish({ score, time })
        }
      } else setTimeout(() => setOpen([]), 800)
    }
  }

  const reset = () => { setCards(deal()); setOpen([]); setMatched([]); setMoves(0); setSecs(0); setRunning(false); setDone(null) }

  return (
    <div>
      <div className="mb-3 flex justify-between text-sm text-slate-500"><span>Moves: <b>{moves}</b></span><span>Time: <b>{secs}s</b></span></div>
      <div className="mx-auto grid max-w-sm grid-cols-4 gap-2.5">
        {cards.map((c) => {
          const show = open.includes(c.id) || matched.includes(c.id)
          return (
            <button key={c.id} onClick={() => flip(c)} aria-label={show ? c.v : 'Hidden card'}
              className={`aspect-square rounded-xl text-2xl transition-all duration-300 ${show ? 'bg-white shadow-inner ring-2 ring-indigo-200 dark:bg-slate-800' : 'bg-gradient-to-br from-indigo-400 to-violet-400'} ${matched.includes(c.id) ? 'opacity-60' : ''}`}>
              {show ? c.v : ''}
            </button>
          )
        })}
      </div>
      {done && <p className="mt-4 text-center text-sm font-semibold text-emerald-600">All matched in {done.time}s. Score {done.score}. Saved.</p>}
      <div className="mt-4 text-center"><Button variant="secondary" onClick={reset}>{done ? 'Play again' : 'Restart'}</Button></div>
    </div>
  )
}
