import { useEffect, useRef, useState } from 'react'
import { Button } from '../ui'

const DURATION = 30
const rand = () => ({ x: 8 + Math.random() * 80, y: 8 + Math.random() * 78 })

export default function FocusChallenge({ onFinish }) {
  const [running, setRunning] = useState(false)
  const [left, setLeft] = useState(DURATION)
  const [hits, setHits] = useState(0)
  const [misses, setMisses] = useState(0)
  const [pos, setPos] = useState(rand)
  const [done, setDone] = useState(null)
  const hitsRef = useRef(0)

  useEffect(() => {
    if (!running) return
    if (left <= 0) {
      setRunning(false)
      const score = Math.max(0, hitsRef.current * 10)
      setDone({ score }); onFinish({ score, time: DURATION })
      return
    }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [running, left])

  // the target jumps if you do not catch it
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setPos(rand()), 1200)
    return () => clearInterval(t)
  }, [running])

  const start = () => { hitsRef.current = 0; setHits(0); setMisses(0); setLeft(DURATION); setDone(null); setPos(rand()); setRunning(true) }
  const hit = (e) => { e.stopPropagation(); hitsRef.current += 1; setHits(hitsRef.current); setPos(rand()) }

  return (
    <div>
      <div className="mb-3 flex justify-between text-sm text-slate-500"><span>Caught: <b>{hits}</b></span><span>Missed clicks: <b>{misses}</b></span><span>Time: <b>{left}s</b></span></div>
      <div onClick={() => running && setMisses((m) => m + 1)}
        className="relative mx-auto h-64 w-full max-w-md overflow-hidden rounded-2xl bg-gradient-to-br from-sky-50 to-violet-50 ring-1 ring-indigo-100 dark:from-slate-800 dark:to-slate-800 dark:ring-slate-700">
        {running && (
          <button onClick={hit} aria-label="Target" className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 shadow-md transition-all duration-200"
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }} />
        )}
        {!running && <div className="grid h-full place-items-center px-6 text-center text-sm text-slate-500">
          {done ? `Time is up. You caught ${hits} targets. Score ${done.score}. Saved.` : 'Click the glowing dot each time it moves. You have 30 seconds.'}</div>}
      </div>
      <div className="mt-4 text-center"><Button onClick={start} disabled={running}>{done ? 'Play again' : 'Start'}</Button></div>
    </div>
  )
}
