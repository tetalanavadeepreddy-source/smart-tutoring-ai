import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth'
import { auth } from '../services/firebase'
import api, { errMsg, fbErr } from '../services/api'
import AuthShell from '../components/AuthShell'
import { Alert, Button } from '../components/ui'

export default function Register() {
  const nav = useNavigate()
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (f.name.trim().length < 2) return setErr('Please enter your full name.')
    if (f.password.length < 8) return setErr('Password must be at least 8 characters.')
    if (f.password !== f.confirm) return setErr('Passwords do not match.')
    setBusy(true)
    try {
      const { user } = await createUserWithEmailAndPassword(auth, f.email.trim(), f.password)
      await updateProfile(user, { displayName: f.name.trim() })
      await user.getIdToken(true)
      try { await api.post('/auth/init') } catch (e3) { console.error(errMsg(e3)) }
      nav('/dashboard')
    } catch (e2) { setErr(fbErr(e2)) } finally { setBusy(false) }
  }

  return (
    <AuthShell title="Create your account" subtitle="Sign up and start preparing for your exams.">
      <form onSubmit={submit} className="space-y-4">
        <Alert>{err}</Alert>
        <div><label className="label" htmlFor="n">Full name</label>
          <input id="n" required className="input" value={f.name} onChange={set('name')} autoComplete="name" /></div>
        <div><label className="label" htmlFor="e">Email address</label>
          <input id="e" type="email" required className="input" value={f.email} onChange={set('email')} autoComplete="email" /></div>
        <div><label className="label" htmlFor="p">Password</label>
          <input id="p" type="password" required className="input" value={f.password} onChange={set('password')} autoComplete="new-password" />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p></div>
        <div><label className="label" htmlFor="c">Confirm password</label>
          <input id="c" type="password" required className="input" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" /></div>
        <Button type="submit" loading={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Already registered? <Link to="/login" className="font-semibold text-indigo-600 hover:underline">Log in</Link>
      </p>
    </AuthShell>
  )
}
