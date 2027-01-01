import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import QuestionImage from './QuestionImage'
import FileLink from './FileLink'
import AnswerPhotos, { photosOf } from './AnswerPhotos'

const letters = 'abcdefghijklmnopqrstuvwxyz'
const fmt = (n) => Number(n ?? 0).toFixed(2)

// how much of the question is right (0 to 1), worked out from the correct answers
function fraction(q) {
  const a = q.answer
  if (!a) return 0
  if (q.type === 'mcq') return q.choices.find((c) => c.id === a.choice_id)?.is_correct ? 1 : 0
  if (q.type === 'multi') {
    const picked = a.choice_ids ?? []
    const right = q.choices.filter((c) => c.is_correct)
    const wrong = q.choices.filter((c) => !c.is_correct)
    const score = picked.filter((id) => right.some((c) => c.id === id)).length / Math.max(1, right.length)
      - picked.filter((id) => wrong.some((c) => c.id === id)).length / Math.max(1, wrong.length)
    return Math.max(0, Math.min(1, score))
  }
  if (q.type === 'numeric') {
    return a.number_value != null && Math.abs(a.number_value - q.correct_number) <= (q.tolerance ?? 0) ? 1 : 0
  }
  return null   // photo: only the teacher's grade says
}

function correctText(q) {
  if (q.type === 'mcq') return q.choices.find((c) => c.is_correct)?.text
  if (q.type === 'multi') return q.choices.filter((c) => c.is_correct).map((c) => c.text).join(', ')
  if (q.type === 'numeric') return q.tolerance ? `${q.correct_number} (± ${q.tolerance})` : String(q.correct_number)
  return null
}

export default function ReviewAttempt({ assessment, onBack }) {
  const [review, setReview] = useState(undefined)   // undefined = loading, null = not available

  useEffect(() => {
    supabase.rpc('get_review', { p_assessment_id: assessment.id })
      .then(({ data }) => setReview(data ?? null))
  }, [assessment.id])

  if (review === undefined) return <p>Loading...</p>
  if (review === null) {
    return <div><button onClick={onBack}>Back</button><p>The correction is not available.</p></div>
  }

  const total = review.questions.reduce((s, q) => s + Number(q.points), 0)

  return (
    <div>
      <button onClick={onBack}>Back</button>
      <h2>{assessment.title}: review</h2>

      <table className="review-summary">
        <tbody>
          <tr><td>Started on</td><td>{new Date(review.started_at).toLocaleString()}</td></tr>
          <tr><td>Completed on</td><td>{review.submitted_at ? new Date(review.submitted_at).toLocaleString() : '-'}</td></tr>
          {review.grade_released ? (
            <>
              <tr><td>Marks</td><td>{fmt(review.grade)} / {fmt(total)}</td></tr>
              <tr><td>Grade</td><td><strong>{fmt((review.grade / total) * 20)}</strong> out of 20.00 ({Math.round((review.grade / total) * 100)}%)</td></tr>
            </>
          ) : (
            <tr><td>Grade</td><td>Not released yet</td></tr>
          )}
        </tbody>
      </table>

      {assessment.attachment_path && (
        <p><FileLink bucket="assessment-files" path={assessment.attachment_path} label="Open the homework file" /></p>
      )}

      {review.questions.map((q, i) => {
        const a = q.answer
        const f = fraction(q)
        const state = q.type === 'photo'
          ? (a?.points != null ? 'Graded by your teacher' : (photosOf(a).length ? 'Answer submitted' : 'Not answered'))
          : !a ? 'Not answered' : f >= 0.999 ? 'Correct' : f > 0 ? 'Partially correct' : 'Incorrect'
        const tone = q.type === 'photo' ? 'neutral' : f >= 0.999 ? 'ok' : f > 0 ? 'part' : 'bad'

        return (
          <div key={q.id} className="qcard">
            <div className="qinfo">
              <h3>Question <span>{i + 1}</span></h3>
              <div>{state}</div>
              <div>
                {review.grade_released && a?.points != null
                  ? `Mark ${fmt(a.points)} out of ${fmt(q.points)}`
                  : `Marked out of ${fmt(q.points)}`}
              </div>
            </div>

            <div className="qbody">
              <p style={{ whiteSpace: 'pre-wrap' }}>{q.text}</p>
              <QuestionImage value={q.image} />

              {(q.type === 'mcq' || q.type === 'multi') && q.choices.map((c, k) => {
                const picked = q.type === 'mcq' ? a?.choice_id === c.id : (a?.choice_ids ?? []).includes(c.id)
                const cls = picked ? (c.is_correct ? 'right' : 'wrong') : ''
                return (
                  <div key={c.id} className={`opt ${cls}`}>
                    <input type={q.type === 'mcq' ? 'radio' : 'checkbox'} checked={picked} disabled readOnly />
                    <span className="l">{letters[k]}.</span>
                    <span>{c.text}<QuestionImage value={c.image} maxWidth={220} maxHeight={180} /></span>
                    {picked && <span className={`mark ${c.is_correct ? 'ok' : 'bad'}`}>{c.is_correct ? '\u2713' : '\u2717'}</span>}
                  </div>
                )
              })}

              {q.type === 'numeric' && (
                <p className={`opt ${a ? (f ? 'right' : 'wrong') : ''}`}>
                  Your answer: {a?.number_value ?? '-'}
                </p>
              )}

              {q.type === 'photo' && (
                photosOf(a).length
                  ? <AnswerPhotos paths={photosOf(a)} />
                  : <p>No photo uploaded</p>
              )}

              {(a?.teacher_file || a?.teacher_comment) && (
                <div className="correction-box">
                  <strong>Your teacher's correction</strong>
                  {a.teacher_file && <p><FileLink bucket="corrections" path={a.teacher_file} label="Open the correction" /></p>}
                  {a.teacher_comment && <p style={{ whiteSpace: 'pre-wrap' }}>{a.teacher_comment}</p>}
                </div>
              )}

              <div className={`feedback ${tone}`}>
                {q.explanation && <div style={{ whiteSpace: 'pre-wrap' }}>{q.explanation}</div>}
                {correctText(q) && <div className="right-answer">The correct answer is: {correctText(q)}</div>}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
