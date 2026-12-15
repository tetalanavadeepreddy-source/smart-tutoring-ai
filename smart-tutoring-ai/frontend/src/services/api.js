import axios from 'axios'
import { auth } from './firebase'

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000' })

// Attach the Firebase ID token to every request
api.interceptors.request.use(async (config) => {
  const user = auth.currentUser
  if (user) config.headers.Authorization = `Bearer ${await user.getIdToken()}`
  return config
})

export const errMsg = (e) => {
  const d = e?.response?.data?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map((x) => x.msg).join('. ')
  if (e?.code === 'ERR_NETWORK') return 'Cannot reach the server. Is the backend running on port 8000?'
  return e?.message || 'Something went wrong. Please try again.'
}

export const fbErr = (e) => {
  const map = {
    'auth/email-already-in-use': 'An account with this email already exists. Try logging in.',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/weak-password': 'Password is too weak. Use at least 8 characters.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/network-request-failed': 'Network error. Check your internet connection.',
  }
  return map[e?.code] || e?.message || 'Authentication failed. Please try again.'
}

export default api
