import { useEffect, useRef, useState } from 'react'
import { client, sync, type Resolution, type SyncResult } from '../domain/cloud-sync'

export function CloudSync({ visible }: { visible: boolean }) {
  const [email, setEmail] = useState('')
  const [account, setAccount] = useState('')
  const [result, setResult] = useState<SyncResult>({ message: '' })
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const owner = useRef('')
  const request = useRef<(resolution?: Resolution) => void>(() => {})

  useEffect(() => {
    let alive = true
    let timer: number
    async function check(resolution?: Resolution) {
      const user = owner.current
      if (!alive || !user || running.current || document.hidden) return
      running.current = true
      setBusy(true)
      const valid = () => alive && owner.current === user
      try {
        const response = await sync(user, valid, resolution)
        if (valid()) setResult(response)
      } catch {
        if (valid()) setResult({ message: 'Sync unavailable. Your local copy is still here. Check your connection and retry.' })
      } finally {
        running.current = false
        if (alive) setBusy(false)
      }
    }
    request.current = check
    function schedule() {
      clearTimeout(timer)
      timer = window.setTimeout(() => void check(), 1200)
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (!alive) return
      owner.current = session?.user.id ?? ''
      setAccount(session?.user.email ?? '')
      if (!session) setResult({ message: '' })
      else schedule()
    })
    const interval = window.setInterval(() => void check(), 60000)
    window.addEventListener('online', schedule)
    window.addEventListener('bobby-data-change', schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      alive = false
      clearTimeout(timer)
      clearInterval(interval)
      data.subscription.unsubscribe()
      window.removeEventListener('online', schedule)
      window.removeEventListener('bobby-data-change', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [])

  function choose(direction: Resolution['direction']) {
    const revision = result.choice
    if (revision === undefined) return
    const message = direction === 'download' ? 'Replace this device’s Bobby data with your cloud copy?'
      : 'Send this device’s workouts, plans, preferences and training history to ' + account + ' and replace any cloud copy?'
    if (confirm(message)) request.current({ direction, revision })
  }
  if (!visible) return null
  return <details className="cloud-sync mini-panel" open={!!account}>
    <summary>Private sync · {account || 'Sign in'}</summary>
    {!account ? <form onSubmit={async event => {
      event.preventDefault()
      const form = event.currentTarget
      const password = String(new FormData(form).get('password'))
      setBusy(true)
      try {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        form.reset()
        setResult({ message: 'Checking cloud copy…' })
      } catch { setResult({ message: 'Could not sign in. Check your email, password and connection.' }) }
      finally { setBusy(false) }
    }}>
      <input type="email" aria-label="Email" autoComplete="username" placeholder="Email" required value={email} onChange={e => setEmail(e.target.value)}/>
      <input name="password" aria-label="Password" type="password" placeholder="Password" required autoComplete="current-password"/>
      <button className="primary-button" disabled={busy}>Sign in</button>
    </form> : <p className="brief-note">Use the same account on both devices. Signing out leaves a local copy on this device.</p>}
    <p role="status">{result.message}</p>
    {account && <>
      {result.choice !== undefined && <>
        <button className="secondary-button" disabled={busy} onClick={() => choose('upload')}>Use this device</button>
        {result.choice > 0 && <button className="secondary-button" disabled={busy} onClick={() => choose('download')}>Use cloud copy</button>}
      </>}
      <button className="text-button" disabled={busy} onClick={() => request.current()}>Sync now</button>
      <button className="text-button" disabled={busy} onClick={async () => {
        const { error } = await client.auth.signOut({ scope: 'local' })
        if (error) setResult({ message: 'Could not sign out. Try again online.' })
      }}>Sign out</button>
    </>}
  </details>
}
