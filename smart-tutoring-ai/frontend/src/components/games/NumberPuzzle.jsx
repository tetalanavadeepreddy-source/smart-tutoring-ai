import { useEffect, useRef, useState } from 'react'
import { Button } from '../ui'

const SOLVED = [1, 2, 3, 4, 5, 6, 7, 8, 0]
const neighbours = (z) => {
  const r = Math.floor(z / 3), c = z % 3, n = []
  if (r > 0) n.push(z - 3); if (r < 2) n.push(z + 3); if (c > 0) n.push(z - 1); if (c < 2) n.push(z + 1)
  return n
}
// shuffle by making random legal moves, so the puzzle is always solvable
const shuffle = () => {
  let b = [...SOLVED], z = 8, last = -1
  for (let i = 0; i < 60; i++) {
    const opts = neighbours(z).filter((n) => n !== last)
    const n = opts[Math.floor(Math.random() * opts.length)]
    ;[b[z], b[n]] = [b[n], b[z]]; last = z; z = n
  }
  return b
}

export default function NumberPuzzle({ onFinish }) {
  const [b, setB] = useState(shuffle)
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

  const move = (i) => {
    if (done) return
    const z = b.indexOf(0)
    if (!neighbours(z).includes(i)) return
    if (!running) { t0.current = Date.now(); setRunning(true) }
    const nb = [...b]; [nb[z], nb[i]] = [nb[i], nb[z]]
    setB(nb); setMoves((m) => m + 1)
    if (nb.every((v, k) => v === SOLVED[k])) {
      const time = Math.round((Date.now() - t0.current) / 1000); setRunning(false)
      const score = Math.max(10, 1000 - (moves + 1) * 5 - time * 2)
      setDone({ score, time }); onFinish({ score, time })
    }
  }
  const reset = () => { setB(shuffle()); setMoves(0); setSecs(0); setRunning(false); setDone(null) }

  return (
    <div>
      <p className="mb-3 text-center text-sm text-slate-500">Slide the tiles into order 1 to 8. Click a tile next to the empty space.</p>
      <div className="mb-3 flex justify-between text-sm text-slate-500"><span>Moves: <b>{moves}</b></span><span>Time: <b>{secs}s</b></span></div>
      <div className="mx-auto grid max-w-[16rem] grid-cols-3 gap-2">
        {b.map((v, i) => (
          <button key={i} onClick={() => move(i)} disabled={v === 0} aria-label={v ? `Tile ${v}` : 'Empty'}
            className={`aspect-square rounded-xl text-2xl font-extrabold transition ${v ? 'bg-gradient-to-br from-sky-400 to-indigo-500 text-white hover:scale-[1.03]' : 'bg-transparent'}`}>{v || ''}</button>
        ))}
      </div>
      {done && <p className="mt-4 text-center text-sm font-semibold text-emerald-600">Solved in {moves} moves and {done.time}s. Score {done.score}. Saved.</p>}
      <div className="mt-4 text-center"><Button variant="secondary" onClick={reset}>{done ? 'New puzzle' : 'Shuffle again'}</Button></div>
    </div>
  )
}
