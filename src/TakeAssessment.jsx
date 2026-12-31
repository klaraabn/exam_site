import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import FileLink from './FileLink'
import QuestionImage from './QuestionImage'

// when must this attempt end? (time limit and/or due date; null = never)
function getDeadline(assessment, sub) {
  const times = []
  if (assessment.time_limit && sub.timer_used) {
    times.push(new Date(sub.started_at).getTime() + assessment.time_limit * 60000)
  }
  if (assessment.due_at) times.push(new Date(assessment.due_at).getTime())
  return times.length ? Math.min(...times) : null
}

// submit + auto-grade on the server
async function finishAttempt(submissionId) {
  const { error } = await supabase.rpc('submit_assessment', { p_submission_id: submissionId })
  if (error) alert('Submit failed: ' + error.message)
}

function formatTime(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function TakeAssessment({ assessment, userId, onDone }) {
  const [loaded, setLoaded] = useState(false)
  const [submission, setSubmission] = useState(null)
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState({})       // { questionId: answer }
  const [current, setCurrent] = useState(0)        // for one-per-page
  const [useTimer, setUseTimer] = useState(true)   // homework choice
  const [secondsLeft, setSecondsLeft] = useState(null)
  const [message, setMessage] = useState('')
  const [photoStatus, setPhotoStatus] = useState({})   // { questionId: message shown under the photo buttons }

  const isExam = assessment.type === 'exam'
  const onePerPage = assessment.layout === 'one_per_page'
  const freeNav = assessment.free_navigation

  // 1. load: existing attempt, questions (without answers), saved answers
  useEffect(() => {
    async function load() {
      const { data: sub } = await supabase.from('submissions').select('*')
        .eq('assessment_id', assessment.id).eq('user_id', userId).maybeSingle()

      const { data: qs } = await supabase.rpc('get_exam_questions',
        { p_assessment_id: assessment.id })
      setQuestions(qs ?? [])

      if (sub) {
        const { data: ans } = await supabase.from('answers').select('*')
          .eq('submission_id', sub.id)
        const map = {}
        for (const a of ans ?? []) map[a.question_id] = a
        setAnswers(map)
        setSubmission(sub)
      }
      setLoaded(true)
    }
    load()
  }, [assessment.id, userId])

  // 2. timer: tick every second, auto-submit at 0
  useEffect(() => {
    if (!submission || submission.status !== 'in_progress') return
    const end = getDeadline(assessment, submission)
    if (!end) return

    const id = setInterval(() => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000))
      setSecondsLeft(left)
      if (left === 0) {
        clearInterval(id)
        finishAttempt(submission.id).then(onDone)
      }
    }, 1000)
    return () => clearInterval(id)
  }, [submission, assessment, onDone])

  // start a new attempt
  async function start() {
    const { data, error } = await supabase.from('submissions').insert({
      assessment_id: assessment.id,
      user_id: userId,
      timer_used: isExam ? true : useTimer,
    }).select().single()
    if (error) { setMessage(error.message); return }
    setSubmission(data)
  }

  // update the screen only (used while typing a number)
  function setLocal(questionId, changes) {
    setAnswers({ ...answers, [questionId]: { ...answers[questionId], ...changes } })
  }

  // update the screen AND save to the database (autosave)
  async function saveAnswer(questionId, changes) {
    const updated = { ...answers[questionId], ...changes }
    setAnswers({ ...answers, [questionId]: updated })
    const { error } = await supabase.from('answers').upsert({
      submission_id: submission.id,
      question_id: questionId,
      choice_id: updated.choice_id ?? null,
      number_value: updated.number_value === '' ? null : updated.number_value ?? null,
      is_flagged: updated.is_flagged ?? false,
      photo_url: updated.photo_url ?? null,
    }, { onConflict: 'submission_id,question_id' })
    setMessage(error ? `Not saved: ${error.message}` : 'Saved')
    return error
  }

  // upload a photo to Storage, then save its path as the answer
  async function uploadPhoto(questionId, file) {
    if (!file) return
    const show = (text) => setPhotoStatus((s) => ({ ...s, [questionId]: text }))
    show('Uploading...')
    const ext = file.name.split('.').pop()
    const path = `${submission.id}/${questionId}-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('answer-photos').upload(path, file)
    if (error) { show(`Upload failed: ${error.message}`); return }
    const saveError = await saveAnswer(questionId, { photo_url: path })
    show(saveError ? `Not saved: ${saveError.message}` : 'Photo uploaded')
  }

  async function handleSubmit() {
    // warn about questions without an answer (photo questions included)
    const missing = questions.filter((q) => {
      const a = answers[q.id]
      if (q.type === 'photo') return !a?.photo_url
      if (q.type === 'numeric') return a?.number_value == null || a.number_value === ''
      return !a?.choice_id
    }).length
    const warning = missing ? `${missing} question(s) have no answer. ` : ''
    if (!window.confirm(`${warning}Submit now? You will not be able to change your answers.`)) return
    await finishAttempt(submission.id)
    onDone()
  }

  // ---------- screens ----------

  if (!loaded) return <p>Loading...</p>

  if (questions.length === 0) {
    return <div><button onClick={onDone}>Back</button><p>This assessment is not available.</p></div>
  }

  if (submission && submission.status !== 'in_progress') {
    return <div><button onClick={onDone}>Back</button><p>Already submitted.</p></div>
  }

  // start screen
  if (!submission) {
    return (
      <div>
        <button onClick={onDone}>Back</button>
        <h2>{assessment.title}</h2>
        {assessment.attachment_path && <p>This assessment has a file. It opens after you click Start.</p>}
        <p>{questions.length} questions
          {assessment.time_limit ? ` · ${assessment.time_limit} min` : ' · no time limit'}</p>
        {!isExam && assessment.time_limit && (
          <label>
            <input type="checkbox" checked={useTimer}
              onChange={(e) => setUseTimer(e.target.checked)} />
            Use the timer
          </label>
        )}
        <br />
        <button onClick={start}>Start</button>
        {message && <p>{message}</p>}
      </div>
    )
  }

  // one question
  function renderQuestion(q, i) {
    const a = answers[q.id]
    return (
      <div key={q.id} style={{ marginBottom: 24 }}>
        <p style={{ whiteSpace: 'pre-wrap' }}><strong>Q{i + 1}.</strong> {q.text} <em>({q.points} pts)</em></p>
        <QuestionImage value={q.image} />

        {q.type === 'mcq' && q.choices.map((c) => (
          <label key={c.id} style={{ display: 'block' }}>
            <input type="radio" name={`q${q.id}`}
              checked={a?.choice_id === c.id}
              onChange={() => saveAnswer(q.id, { choice_id: c.id })} />
            <span>{c.text}<QuestionImage value={c.image} maxWidth={260} /></span>
          </label>
        ))}

        {q.type === 'numeric' && (
          <input type="number" step="any" placeholder="Your answer"
            value={a?.number_value ?? ''}
            onChange={(e) => setLocal(q.id, { number_value: e.target.value })}
            onBlur={(e) => saveAnswer(q.id, {
              number_value: e.target.value === '' ? null : Number(e.target.value),
            })} />
        )}

        {q.type === 'photo' && (
          <div className="photo-buttons">
            {/* capture="environment" opens the phone's back camera directly */}
            <label className="file-btn">
              Take photo
              <input type="file" accept="image/*" capture="environment" hidden
                onChange={(e) => uploadPhoto(q.id, e.target.files[0])} />
            </label>
            <label className="file-btn secondary">
              Choose from gallery
              <input type="file" accept="image/*" hidden
                onChange={(e) => uploadPhoto(q.id, e.target.files[0])} />
            </label>
            {photoStatus[q.id]
              ? <p>{photoStatus[q.id]}</p>
              : a?.photo_url && <p>Photo uploaded. Take or choose another to replace it.</p>}
          </div>
        )}

        <label style={{ display: 'block' }}>
          <input type="checkbox" checked={a?.is_flagged ?? false}
            onChange={(e) => saveAnswer(q.id, { is_flagged: e.target.checked })} />
          Flag this question
        </label>
      </div>
    )
  }

  const isLast = current === questions.length - 1

  return (
    <div>
      <h2>{assessment.title}</h2>
      {assessment.attachment_path && (
        <p><FileLink bucket="assessment-files" path={assessment.attachment_path} label="Open the homework file" /></p>
      )}
      {secondsLeft !== null && <p><strong>Time left: {formatTime(secondsLeft)}</strong></p>}
      {message && <p>{message}</p>}

      {onePerPage ? (
        <div>
          {freeNav && (
            <div>
              {questions.map((q, i) => (
                <button key={q.id} onClick={() => setCurrent(i)}>
                  {i + 1}{answers[q.id]?.is_flagged ? ' (flag)' : ''}
                </button>
              ))}
            </div>
          )}

          {renderQuestion(questions[current], current)}

          {freeNav && current > 0 && (
            <button onClick={() => setCurrent(current - 1)}>Previous</button>
          )}
          {!isLast && <button onClick={() => setCurrent(current + 1)}>Next</button>}
          {(isLast || freeNav) && <button onClick={handleSubmit}>Submit</button>}
        </div>
      ) : (
        <div>
          {questions.map((q, i) => renderQuestion(q, i))}
          <button onClick={handleSubmit}>Submit</button>
        </div>
      )}
    </div>
  )
}