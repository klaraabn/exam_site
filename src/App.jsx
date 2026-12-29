import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import Login from './Login'

export default function App() {
  const [session, setSession] = useState(null)

  useEffect(() => {
    // check if someone is already logged in
    supabase.auth.getSession().then(({ data }) => setSession(data.session))

    // update automatically on login / logout
    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, session) => setSession(session))

    return () => subscription.unsubscribe()
  }, [])

  if (!session) return <Login />

  return (
    <div>
      <p>Logged in as {session.user.email}</p>
      <button onClick={() => supabase.auth.signOut()}>Log out</button>
    </div>
  )
}