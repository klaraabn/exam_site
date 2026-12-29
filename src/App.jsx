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

  // when someone logs in, fetch their row from profiles
  useEffect(() => {
    if (!session)  return 
    supabase.from('profiles').select('*').eq('id', session.user.id).single()
      .then(({ data }) => setProfile(data))
  }, [session])

  if (!session) return <Login />
  if (!profile || profile.id !== session.user.id) return <p>Loading...</p>

  return (
    <div>
      <p>Logged in as {profile.name} ({profile.role})</p>
      <button onClick={() => supabase.auth.signOut()}>Log out</button>
      {profile.role === 'teacher' ? <TeacherDashboard /> : <StudentDashboard userId={profile.id} />}
    </div>
  )
}