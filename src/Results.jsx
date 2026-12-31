import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'


function PhotoLink({ path }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    supabase.storage.from('answer-photos').createSignedUrl(path, 3600)
      .then(({ data }) => setUrl(data?.signedUrl))
  }, [path])
  return url ? <a href={url} target="_blank">View photo</a> : 'Loading photo...'
}
const statusLabel = {
  in_progress: 'In progress',
  submitted: 'Needs grading',
  graded: 'Graded',
}

export default function Results({ assessment, onBack }) {
  const [questions, setQuestions] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [openId, setOpenId] = useState(null)      // submission being viewed
  const [answers, setAnswers] = useState({})       // { questionId: answer }
  const [refresh, setRefresh] = useState(0)

  // questions with choices (teacher can see the answer key)
  useEffect(() => {
    supabase.from('questions').select('*, choices(*)')
      .eq('assessment_id', assessment.id).order('id')
      .then(({ data }) => setQuestions(data ?? []))
  }, [assessment.id])

  // every student's attempt, with their name
  useEffect(() => {
    supabase.from('submissions').select('*, profiles(name, email)')
      .eq('assessment_id', assessment.id).order('submitted_at')
      .then(({ data }) => setSubmissions(data ?? []))
  }, [assessment.id, refresh])

  // answers of the attempt being viewed
  useEffect(() => {
    if (!openId) return
    supabase.from('answers').select('*').eq('submission_id', openId)
      .then(({ data }) => {
        const map = {}
        for (const a of data ?? []) map[a.question_id] = a
        setAnswers(map)
      })
  }, [openId, refresh])

  // change one question's points, then recompute the total
  async function overridePoints(answer, value) {
    await supabase.from('answers')
      .update({ points: value === '' ? null : Number(value), overridden: true })
      .eq('id', answer.id)

    const { data } = await supabase.from('answers').select('points')
      .eq('submission_id', answer.submission_id)
    const total = (data ?? []).reduce((sum, a) => sum + (a.points ?? 0), 0)
    const pending = (data ?? []).some((a) => a.points === null)

    await supabase.from('submissions')
      .update({ grade: total, status: pending ? 'submitted' : 'graded' })
      .eq('id', answer.submission_id)
    setRefresh((r) => r + 1)
  }

  async function toggleRelease(sub) {
    await supabase.from('submissions')
      .update({ grade_released: !sub.grade_released })
      .eq('id', sub.id)
    setRefresh((r) => r + 1)
  }

  function studentAnswer(q, a) {
    if (!a) return 'No answer'
    if (q.type === 'mcq') return q.choices.find((c) => c.id === a.choice_id)?.text ?? 'No answer'
    if (q.type === 'numeric') return a.number_value ?? 'No answer'
       return a.photo_url ? <PhotoLink path={a.photo_url} /> : 'No photo'
  }

  function correctAnswer(q) {
    if (q.type === 'mcq') return q.choices.find((c) => c.is_correct)?.text
    if (q.type === 'numeric') return `${q.correct_number} ± ${q.tolerance}`
    return 'Graded by you'
  }

  const total = questions.length
  const open = submissions.find((s) => s.id === openId)

  // ---------- one student's answers ----------
  if (open) {
    return (
      <div>
        <button onClick={() => setOpenId(null)}>Back to results</button>
        <h2>{open.profiles?.name}: {assessment.title}</h2>
        <p>
          {statusLabel[open.status]} · Grade: {open.grade ?? '-'} / {total}
          {' '}
          <button onClick={() => toggleRelease(open)}>
            {open.grade_released ? 'Hide grade' : 'Release grade'}
          </button>
        </p>

        <ol>
          {questions.map((q) => {
            const a = answers[q.id]
            return (
              <li key={q.id} style={{ marginBottom: 16 }}>
                <p>{q.text} {a?.is_flagged && '(flagged)'}</p>
                <p>Student: {studentAnswer(q, a)}</p>
                <p>Correct: {correctAnswer(q)}</p>
                {a ? (
                  <label>
                    Points:{' '}
                    <input type="number" step="any" style={{ width: 60 }}
                      key={`${a.id}-${a.points}`}
                      defaultValue={a.points ?? ''}
                      onBlur={(e) => {
                        if (e.target.value !== String(a.points ?? '')) overridePoints(a, e.target.value)
                      }} />
                    {a.overridden && ' (changed by you)'}
                  </label>
                ) : (
                  <p>Points: 0</p>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    )
  }

  // ---------- list of all students ----------
  return (
    <div>
      <button onClick={onBack}>Back</button>
      <h2>{assessment.title}: results</h2>
      {submissions.length === 0 && <p>No attempts yet</p>}

      <table>
        <thead>
          <tr><th>Student</th><th>Status</th><th>Grade</th><th>Released</th><th></th></tr>
        </thead>
        <tbody>
          {submissions.map((s) => (
            <tr key={s.id}>
              <td>{s.profiles?.name}</td>
              <td>{statusLabel[s.status]}</td>
              <td>{s.grade ?? '-'} / {total}</td>
              <td>{s.grade_released ? 'Yes' : 'No'}</td>
              <td>
                <button onClick={() => setOpenId(s.id)}>View</button>
                <button onClick={() => toggleRelease(s)}>
                  {s.grade_released ? 'Hide' : 'Release'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}