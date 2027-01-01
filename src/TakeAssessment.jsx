import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import FileLink from './FileLink'
import QuestionImage from './QuestionImage'
import AnswerPhotos, { photosOf } from './AnswerPhotos'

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
      choice_ids: updated.choice_ids ?? null,
      number_value: updated.number_value === '' ? null : updated.number_value ?? null,
      is_flagged: updated.is_flagged ?? false,
      photo_url: updated.photo_url ?? null,
      photo_urls: updated.photo_urls ?? null,
    }, { onConflict: 'submission_id,question_id' })
    setMessage(error ? `Not saved: ${error.message}` : 'Saved')
    return error
  }

  // upload one or more photos to Storage, then add their paths to the answer
  async function uploadPhotos(questionId, fileList) {
    const files = [...(fileList ?? [])]
    if (!files.length) return
    const show = (text) => setPhotoStatus((s) => ({ ...s, [questionId]: text }))
    const added = []
    for (let i = 0; i < files.length; i++) {
      show(`Uploading ${i + 1} / ${files.length}...`)
      const ext = files[i].name.split('.').pop()
      const path = `${submission.id}/${questionId}-${Date.now()}-${i}.${ext}`
      const { error } = await supabase.storage.from('answer-photos').upload(path, files[i])
      if (error) { show(`Upload failed: ${error.message}`); break }
      added.push(path)
    }
    if (!added.length) return
    const all = [...photosOf(answers[questionId]), ...added]
    const saveError = await saveAnswer(questionId, { photo_urls: all })
    show(saveError ? `Not saved: ${saveError.message}` : `${all.length} photo(s) uploaded`)
  }

  // take one photo off the answer (the file stays in storage)
  async function removePhoto(questionId, path) {
    const rest = photosOf(answers[questionId]).filter((p) => p !== path)
    await saveAnswer(questionId, { photo_urls: rest, photo_url: null })
    setPhotoStatus((s) => ({ ...s, [questionId]: `${rest.length} photo(s) uploaded` }))
  }

  // has the student answered this question? (used by the info box, the navigation and submit)
  function isAnswered(q) {
    const a = answers[q.id]
    if (q.type === 'photo') return photosOf(a).length > 0
    if (q.type === 'numeric') return a?.number_value != null && a.number_value !== ''
    if (q.type === 'multi') return !!a?.choice_ids?.length
    return !!a?.choice_id
  }

  async function handleSubmit() {
    // warn about questions without an answer (photo questions included)
    const missing = questions.filter((q) => !isAnswered(q)).length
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

  const letters = 'abcdefghijklmnopqrstuvwxyz'
  const isLast = current === questions.length - 1

  // can the student jump to question i from the navigation panel?
  function canJump(i) {
    return !onePerPage || freeNav || i === current
  }

  function goTo(i) {
    if (onePerPage) {
      setCurrent(i)
      window.scrollTo({ top: 0 })
    } else {
      document.getElementById(`question-${i}`)?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  // one question, Moodle style: info box on the left, question on the right
  function renderQuestion(q, i) {
    const a = answers[q.id]
    return (
      <div key={q.id} id={`question-${i}`} className="qcard">
        <div className="qinfo">
          <h3>Question <span>{i + 1}</span></h3>
          <div>{isAnswered(q) ? 'Answer saved' : 'Not yet answered'}</div>
          <div>Marked out of {Number(q.points).toFixed(2)}</div>
          <button type="button" className="flag-btn"
            onClick={() => saveAnswer(q.id, { is_flagged: !a?.is_flagged })}>
            {a?.is_flagged ? '\u2691 Remove flag' : '\u2690 Flag question'}
          </button>
        </div>

        <div className="qbody">
          <p style={{ whiteSpace: 'pre-wrap' }}>{q.text}</p>
          <QuestionImage value={q.image} />

          {q.type === 'mcq' && (
            <>
              <p className="hint">Select one:</p>
              {q.choices.map((c, k) => (
                <label key={c.id} className="opt">
                  <input type="radio" name={`q${q.id}`}
                    checked={a?.choice_id === c.id}
                    onChange={() => saveAnswer(q.id, { choice_id: c.id })} />
                  <span className="l">{letters[k]}.</span>
                  <span>{c.text}<QuestionImage value={c.image} maxWidth={220} maxHeight={180} /></span>
                </label>
              ))}
            </>
          )}

          {q.type === 'multi' && (
            <>
              <p className="hint">Select one or more:</p>
              {q.choices.map((c, k) => {
                const picked = a?.choice_ids ?? []
                return (
                  <label key={c.id} className="opt">
                    <input type="checkbox"
                      checked={picked.includes(c.id)}
                      onChange={(e) => saveAnswer(q.id, {
                        choice_ids: e.target.checked
                          ? [...picked, c.id]
                          : picked.filter((id) => id !== c.id),
                      })} />
                    <span className="l">{letters[k]}.</span>
                    <span>{c.text}<QuestionImage value={c.image} maxWidth={220} maxHeight={180} /></span>
                  </label>
                )
              })}
            </>
          )}

          {q.type === 'numeric' && (
            <label className="answer-row">
              Answer:
              <input type="number" step="any" style={{ width: 200 }}
                value={a?.number_value ?? ''}
                onChange={(e) => setLocal(q.id, { number_value: e.target.value })}
                onBlur={(e) => saveAnswer(q.id, {
                  number_value: e.target.value === '' ? null : Number(e.target.value),
                })} />
            </label>
          )}

          {q.type === 'photo' && (
            <div className="photo-buttons">
              {/* capture="environment" opens the phone's back camera directly */}
              <label className="file-btn">
                Take photo
                <input type="file" accept="image/*" capture="environment" hidden
                  onChange={(e) => { uploadPhotos(q.id, e.target.files); e.target.value = '' }} />
              </label>
              <label className="file-btn secondary">
                Choose from gallery
                <input type="file" accept="image/*" multiple hidden
                  onChange={(e) => { uploadPhotos(q.id, e.target.files); e.target.value = '' }} />
              </label>
              <p>
                {photoStatus[q.id] ?? (photosOf(a).length
                  ? `${photosOf(a).length} photo(s) uploaded. Add more pages if needed.`
                  : 'You can add several photos, one per page of your work.')}
              </p>
              <AnswerPhotos paths={photosOf(a)} onRemove={(p) => removePhoto(q.id, p)} />
            </div>
          )}
        </div>
      </div>
    )
  }

  // right-hand panel: timer, numbered buttons, finish link
  const navPanel = (
    <aside className="qnav">
      <div className="nav-card">
        <h3>Quiz navigation</h3>
        {secondsLeft !== null && (
          <div className={`timer ${secondsLeft < 300 ? 'low' : ''}`}>Time left {formatTime(secondsLeft)}</div>
        )}
        <div className="nbs">
          {questions.map((q, i) => {
            const cls = ['nb']
            if (isAnswered(q)) cls.push('ans')
            if (answers[q.id]?.is_flagged) cls.push('flg')
            if (onePerPage && i === current) cls.push('cur')
            return (
              <button key={q.id} type="button" className={cls.join(' ')}
                disabled={!canJump(i)} onClick={() => goTo(i)}
                aria-label={`Question ${i + 1}`}>
                {i + 1}
              </button>
            )
          })}
        </div>
        <button type="button" className="link" onClick={handleSubmit}>Finish attempt ...</button>
        {message && <p className="save-status">{message}</p>}
      </div>
    </aside>
  )

  return (
    <div>
      <h2>{assessment.title}</h2>
      {assessment.attachment_path && (
        <p><FileLink bucket="assessment-files" path={assessment.attachment_path} label="Open the homework file" /></p>
      )}

      <div className="attempt">
        <div>
          {onePerPage
            ? renderQuestion(questions[current], current)
            : questions.map((q, i) => renderQuestion(q, i))}

          <div className="page-nav">
            <span>
              {onePerPage && freeNav && current > 0 && (
                <button type="button" className="secondary-btn" onClick={() => goTo(current - 1)}>Previous page</button>
              )}
            </span>
            <span>
              {onePerPage && !isLast
                ? <button type="button" onClick={() => goTo(current + 1)}>Next page</button>
                : <button type="button" onClick={handleSubmit}>Finish attempt ...</button>}
            </span>
          </div>
        </div>
        {navPanel}
      </div>
    </div>
  )
}
