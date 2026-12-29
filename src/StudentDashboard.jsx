import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// is the assessment open right now?
function availability(a) {
  const now = new Date()
  if (a.start_at && now < new Date(a.start_at)) return 'not_open'
  if (a.due_at && now > new Date(a.due_at)) return 'closed'
  return 'open'
}

export default function StudentDashboard({ userId }) {
  const [assessments, setAssessments] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    // RLS only returns the assessments assigned to this student
    supabase.from('assessments').select('*').order('start_at')
      .then(({ data }) => setAssessments(data ?? []))

    // this student's attempts, to know what's started or submitted
    supabase.from('submissions').select('*').eq('user_id', userId)
      .then(({ data }) => setSubmissions(data ?? []))
  }, [userId])

  if (selected) {
    return (
      <div>
        <button onClick={() => setSelected(null)}>Back</button>
        <h2>{selected.title}</h2>
        <p>Exam page coming next</p>
      </div>
    )
  }

  function status(a) {
    const sub = submissions.find((s) => s.assessment_id === a.id)
    if (sub && sub.status !== 'in_progress') {
      return sub.grade_released ? `Grade: ${sub.grade}` : 'Submitted, waiting for grade'
    }
    const state = availability(a)
    if (state === 'not_open') return 'Not open yet'
    if (state === 'closed') return 'Closed'
    return (
      <button onClick={() => setSelected(a)}>{sub ? 'Continue' : 'Start'}</button>
    )
  }

  return (
    <div>
      <h2>My assessments</h2>
      {assessments.length === 0 && <p>Nothing assigned yet</p>}
      <ul>
        {assessments.map((a) => (
          <li key={a.id}>
            <strong>{a.title}</strong> ({a.type})
            {a.time_limit ? ` · ${a.time_limit} min` : ''}
            <br />
            {a.start_at && `Opens: ${new Date(a.start_at).toLocaleString()}`}
            {a.due_at && ` · Due: ${new Date(a.due_at).toLocaleString()}`}
            <br />
            {status(a)}
          </li>
        ))}
      </ul>
    </div>
  )
}