import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import QuestionImage from './QuestionImage'
import FileLink from './FileLink'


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
  const [reviewReleased, setReviewReleased] = useState(assessment.review_released)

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

  // set one question's points (even if the student left it empty), then recompute the total
  async function setPoints(submissionId, questionId, answer, value) {
    const points = value === '' ? null : Number(value)

    if (answer) {
      await supabase.from('answers')
        .update({ points, overridden: true })
        .eq('id', answer.id)
    } else {
      // no answer row yet (e.g. no photo uploaded): create one holding the points
      await supabase.from('answers')
        .insert({ submission_id: submissionId, question_id: questionId, points, overridden: true })
    }

    const { data } = await supabase.from('answers').select('points')
      .eq('submission_id', submissionId)
    const total = (data ?? []).reduce((sum, a) => sum + (a.points ?? 0), 0)
    const pending = (data ?? []).some((a) => a.points === null)

    await supabase.from('submissions')
      .update({ grade: total, status: pending ? 'submitted' : 'graded' })
      .eq('id', submissionId)
    setRefresh((r) => r + 1)
  }

  // save fields on a student's answer, creating the answer row if the student left it empty
  async function saveOnAnswer(submissionId, questionId, answer, fields) {
    const { error } = answer
      ? await supabase.from('answers').update(fields).eq('id', answer.id)
      : await supabase.from('answers').insert({ submission_id: submissionId, question_id: questionId, ...fields })
    if (error) { alert(error.message); return }
    setRefresh((r) => r + 1)
  }

  // upload my corrected version of a student's work (annotated photo, PDF...)
  async function uploadCorrection(submissionId, questionId, answer, file) {
    if (!file) return
    const ext = file.name.split('.').pop()
    const path = `${submissionId}/${questionId}-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('corrections').upload(path, file)
    if (error) { alert(`Upload failed: ${error.message}`); return }
    await saveOnAnswer(submissionId, questionId, answer, { teacher_file: path })
  }

  // correction: one switch for the whole assessment
  async function toggleReview() {
    const { error } = await supabase.from('assessments')
      .update({ review_released: !reviewReleased }).eq('id', assessment.id)
    if (error) { alert(`Could not change the correction: ${error.message}`); return }
    setReviewReleased(!reviewReleased)
  }

  // release every submitted student's grade at once
  async function releaseAllGrades() {
    const { error } = await supabase.from('submissions')
      .update({ grade_released: true })
      .eq('assessment_id', assessment.id).neq('status', 'in_progress')
    if (error) alert(`Could not release the grades: ${error.message}`)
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
    if (q.type === 'multi') {
      const picked = q.choices.filter((c) => (a.choice_ids ?? []).includes(c.id)).map((c) => c.text)
      return picked.length ? picked.join(', ') : 'No answer'
    }
    if (q.type === 'numeric') return a.number_value ?? 'No answer'
       return a.photo_url ? <PhotoLink path={a.photo_url} /> : 'No photo'
  }

  function correctAnswer(q) {
    if (q.type === 'mcq') return q.choices.find((c) => c.is_correct)?.text
    if (q.type === 'multi') return q.choices.filter((c) => c.is_correct).map((c) => c.text).join(', ')
    if (q.type === 'numeric') return `${q.correct_number} ± ${q.tolerance}`
    return 'Graded by you'
  }

  const total = questions.reduce((sum, q) => sum + Number(q.points ?? 1), 0)   // maximum grade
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
                <p style={{ whiteSpace: 'pre-wrap' }}>{q.text} {a?.is_flagged && '(flagged)'}</p>
                <QuestionImage value={q.image} maxWidth={320} />
                <p>Student: {studentAnswer(q, a)}</p>
                <p>Correct: {correctAnswer(q)}</p>
                {q.explanation && <p className="hint" style={{ whiteSpace: 'pre-wrap' }}>Explanation: {q.explanation}</p>}
                <label>
                  Points:{' '}
                  <input type="number" step="any" style={{ width: 80 }}
                    key={`${q.id}-${a?.id}-${a?.points}`}
                    defaultValue={a?.points ?? ''}
                    placeholder={a ? '' : '0'}
                    onBlur={(e) => {
                      if (e.target.value !== String(a?.points ?? '')) {
                        setPoints(open.id, q.id, a, e.target.value)
                      }
                    }} />
                  {' '}/ {q.points}
                  {a?.overridden ? ' (changed by you)' : ' (type, then click outside to save)'}
                </label>

                {q.type === 'photo' && (
                  <div className="correction-box">
                    <strong>Your correction for this student</strong>
                    {a?.teacher_file
                      ? <p><FileLink bucket="corrections" path={a.teacher_file} label="View the correction you uploaded" /></p>
                      : <p className="hint">No correction uploaded yet</p>}
                    <label>
                      {a?.teacher_file ? 'Replace:' : 'Upload:'}
                      <input type="file" accept="image/*,application/pdf"
                        key={`${q.id}-${a?.teacher_file}`}
                        onChange={(e) => uploadCorrection(open.id, q.id, a, e.target.files[0])} />
                    </label>
                    <textarea placeholder="Comment for the student (optional, saved when you click outside)"
                      key={`${q.id}-${a?.id}-comment`}
                      defaultValue={a?.teacher_comment ?? ''}
                      onBlur={(e) => {
                        if (e.target.value !== (a?.teacher_comment ?? '')) {
                          saveOnAnswer(open.id, q.id, a, { teacher_comment: e.target.value || null })
                        }
                      }} />
                  </div>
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
      <p>
        <button onClick={toggleReview}>
          {reviewReleased ? 'Hide correction' : 'Release correction'}
        </button>
        <button className="secondary-btn" onClick={releaseAllGrades}>Release all grades</button>
      </p>
      <p className="hint">
        Correction is {reviewReleased ? 'visible' : 'hidden'}: students who submitted
        {reviewReleased ? ' can' : ' cannot'} see their answers, the correct answers, the explanations
        and the corrections you uploaded. Their marks show once their grade is released too.
      </p>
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