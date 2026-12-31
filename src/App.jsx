import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import Login from './Login'
import TeacherDashboard from './TeacherDashboard'
import StudentDashboard from './StudentDashboard'

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, session) => setSession(session))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    supabase.from('profiles').select('*').eq('id', session.user.id).single()
      .then(({ data }) => setProfile(data))
  }, [session])

  if (!session) return <Login />
  if (!profile || profile.id !== session.user.id) return <p className="container">Loading...</p>

  return (
    <>
      <header className="topbar">
        <span className="brand">Exam Site</span>
        <div className="user">
          <span>{profile.name} · {profile.role}</span>
          <button onClick={() => supabase.auth.signOut()}>Log out</button>
        </div>
      </header>

      <main className="container">
        {profile.role === 'teacher'
          ? <TeacherDashboard />
          : <StudentDashboard userId={profile.id} />}
      </main>
    </>
  )
}