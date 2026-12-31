import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import TakeAssessment from './TakeAssessment'
import ReviewAttempt from './ReviewAttempt'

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
  const [reviewing, setReviewing] = useState(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    supabase.from('assessments').select('*').order('start_at')
      .then(({ data }) => setAssessments(data ?? []))
    supabase.from('submissions').select('*').eq('user_id', userId)
      .then(({ data }) => setSubmissions(data ?? []))
  }, [userId, refresh])

  if (reviewing) {
    return <ReviewAttempt assessment={reviewing} onBack={() => setReviewing(null)} />
  }

  if (selected) {
    return (
      <TakeAssessment
        assessment={selected}
        userId={userId}
        onDone={() => { setSelected(null); setRefresh((r) => r + 1) }}
      />
    )
  }

  function status(a) {
    const sub = submissions.find((s) => s.assessment_id === a.id)
    if (sub && sub.status !== 'in_progress') {
      const text = sub.grade_released ? `Grade: ${sub.grade}` : 'Submitted, waiting for grade'
      return (
        <>
          {text}{' '}
          {a.review_released && <button onClick={() => setReviewing(a)}>Review</button>}
        </>
      )
    }
    const state = availability(a)
    if (state === 'not_open') return 'Not open yet'
    if (state === 'closed') return 'Closed'
    return <button onClick={() => setSelected(a)}>{sub ? 'Continue' : 'Start'}</button>
  }

  return (
    <div>
      <h2>My assessments</h2>
      {assessments.length === 0 && <p>Nothing assigned yet</p>}
      <ul className="list">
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