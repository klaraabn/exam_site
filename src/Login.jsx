import { useState } from 'react'
import { supabase } from './supabaseClient'

export default function Login() {
  // state: what the user typed + any error message
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const[loading, setLoading] = useState(false)
  // 2. runs when the form is submitted
  async function handleSubmit(e) {
    e.preventDefault()          // stop the page from reloading
    setError('')                // clear any old error
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) setError(error.message)
  }

  // 3. what appears on screen
  return (
    <form className="login" onSubmit={handleSubmit}>
      <h2>Log in</h2>

      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <button type="submit" disabled={loading}>
        {loading ? 'Logging in...': 'Log in'}
      </button>

      {error && <p>{error}</p>}
    </form>
  )
}