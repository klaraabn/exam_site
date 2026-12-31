import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import AssignStudents from './AssignStudents'
import AttachmentUpload from './AttachmentUpload'
import EditAssessment from './EditAssessment'
import ImportQuestions from './ImportQuestions'
import QuestionImage from './QuestionImage'

const emptyChoices = () => [
  { text: '', is_correct: true },
  { text: '', is_correct: false },
]

export default function QuestionEditor({ assessment, onBack }) {
  const [info, setInfo] = useState(assessment)   // latest settings, updated after editing
  const [questions, setQuestions] = useState([])
  const [refresh, setRefresh] = useState(0)
  const [text, setText] = useState('')
  const [type, setType] = useState('mcq')
  const [choices, setChoices] = useState(emptyChoices())
  const [correctNumber, setCorrectNumber] = useState('')
  const [tolerance, setTolerance] = useState('0')
  const [maxPoints, setMaxPoints] = useState('1')
  const [explanation, setExplanation] = useState('')
  const [svg, setSvg] = useState('')             // optional diagram code
  const [imageFile, setImageFile] = useState(null) // optional picture to upload
  const [fileKey, setFileKey] = useState(0)        // resets the file input after adding
  const [message, setMessage] = useState('')

  // load this assessment's questions, with their choices
  useEffect(() => {
    supabase.from('questions').select('*, choices(*)')
      .eq('assessment_id', assessment.id).order('id')
      .then(({ data }) => setQuestions(data ?? []))
  }, [assessment.id, refresh])

  function updateChoiceText(i, value) {
    setChoices(choices.map((c, j) => (j === i ? { ...c, text: value } : c)))
  }

  // multiple-answer questions: tick or untick one choice
  function toggleCorrect(i) {
    setChoices(choices.map((c, j) => (j === i ? { ...c, is_correct: !c.is_correct } : c)))
  }

  function markCorrect(i) {
    setChoices(choices.map((c, j) => ({ ...c, is_correct: j === i })))
  }

  async function deleteQuestion(id) {
    const { error } = await supabase.from('questions').delete().eq('id', id)
    if (error) { setMessage(error.message); return }
    setRefresh((r) => r + 1)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage('')

    const hasChoices = type === 'mcq' || type === 'multi'
    if (type === 'multi' && !choices.some((c) => c.is_correct)) {
      setMessage('Tick at least one correct choice')
      return
    }

    if (hasChoices && choices.some((c) => c.text.trim() === '')) {
      setMessage('Fill in every choice or remove the empty ones')
      return
    }

    if (svg.trim() && !svg.trim().startsWith('<svg')) {
      setMessage('The diagram code must start with <svg')
      return
    }

    // optional picture: upload it first, then store its path with the question
    let image = svg.trim() || null
    if (imageFile) {
      const safeName = imageFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${assessment.id}/${Date.now()}-${safeName}`
      const { error: uploadError } = await supabase.storage.from('question-images').upload(path, imageFile)
      if (uploadError) { setMessage(`Picture upload failed: ${uploadError.message}`); return }
      image = `storage:${path}`
    }

    // 1. insert the question and get it back (we need its id)
    const { data: q, error } = await supabase.from('questions').insert({
      assessment_id: assessment.id,
      text,
      type,
      correct_number: type === 'numeric' ? Number(correctNumber) : null,
      tolerance: type === 'numeric' ? Number(tolerance || 0) : 0,
      points: Number(maxPoints || 1),
      image,
      explanation: explanation.trim() || null,
    }).select().single()

    if (error) { setMessage(error.message); return }

    // 2. for MCQ, insert its choices linked to that question id
    if (hasChoices) {
      const { error: choiceError } = await supabase.from('choices').insert(
        choices.map((c) => ({ question_id: q.id, text: c.text, is_correct: c.is_correct }))
      )
      if (choiceError) { setMessage(choiceError.message); return }
    }

    setText(''); setChoices(emptyChoices()); setCorrectNumber(''); setTolerance('0'); setMaxPoints('1')
    setSvg(''); setImageFile(null); setFileKey((k) => k + 1); setExplanation('')
    setMessage('Question added')
    setRefresh((r) => r + 1)
  }

  return (
    <div>
      <button onClick={onBack}>Back</button>
      <h2>{info.title}: questions</h2>
      <EditAssessment assessment={info} onSaved={setInfo} />
      <AssignStudents assessmentId={assessment.id} />
      <AttachmentUpload assessment={assessment} />
      <ImportQuestions assessmentId={assessment.id} onImported={() => setRefresh((r) => r + 1)} />
      <ol>
        {questions.map((q) => (
          <li key={q.id}>
            <span style={{ whiteSpace: 'pre-wrap' }}>{q.text}</span> [{q.type} · {q.points} pts]
            <button onClick={() => deleteQuestion(q.id)}>Delete</button>
            <QuestionImage value={q.image} maxWidth={240} />
            {(q.type === 'mcq' || q.type === 'multi') && (
              <ul>
                {q.choices.map((c) => (
                  <li key={c.id}>{c.text}{c.is_correct && ' (correct)'}<QuestionImage value={c.image} maxWidth={160} /></li>
                ))}
              </ul>
            )}
            {q.type === 'numeric' && <span> = {q.correct_number} ± {q.tolerance}</span>}
          </li>
        ))}
      </ol>

      <form onSubmit={handleSubmit}>
        <h3>Add a question</h3>

        <textarea placeholder="Question text" value={text}
          onChange={(e) => setText(e.target.value)} required />

        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="mcq">MCQ (one answer)</option>
          <option value="multi">MCQ (several answers)</option>
          <option value="numeric">Numeric</option>
          <option value="photo">Photo upload</option>
        </select>

        {(type === 'mcq' || type === 'multi') && (
          <div>
            <p>{type === 'multi' ? 'Tick every correct choice:' : 'Select the correct choice:'}</p>
            {choices.map((c, i) => (
              <div key={i}>
                {type === 'multi'
                  ? <input type="checkbox" checked={c.is_correct} onChange={() => toggleCorrect(i)} />
                  : <input type="radio" name="correct" checked={c.is_correct} onChange={() => markCorrect(i)} />}
                <input placeholder={`Choice ${i + 1}`} value={c.text}
                  onChange={(e) => updateChoiceText(i, e.target.value)} />
              </div>
            ))}
            <button type="button"
              onClick={() => setChoices([...choices, { text: '', is_correct: false }])}>
              + Add choice
            </button>
          </div>
        )}

        {type === 'numeric' && (
          <div>
            <input type="number" step="any" placeholder="Correct answer" value={correctNumber}
              onChange={(e) => setCorrectNumber(e.target.value)} required />
            <input type="number" step="any" placeholder="Tolerance" value={tolerance}
              onChange={(e) => setTolerance(e.target.value)} />
          </div>
        )}

        <details>
          <summary>Add a diagram or picture (optional)</summary>
          <textarea placeholder="Paste diagram code starting with <svg ...>" value={svg}
            onChange={(e) => setSvg(e.target.value)} />
          {svg.trim().startsWith('<svg') && <QuestionImage value={svg.trim()} maxWidth={240} />}
          <p>or upload a picture:</p>
          <input key={fileKey} type="file" accept="image/*"
            onChange={(e) => setImageFile(e.target.files[0] ?? null)} />
        </details>

        <textarea placeholder="Explanation shown in the correction (optional)" value={explanation}
          onChange={(e) => setExplanation(e.target.value)} />

        <label>
          Points
          <input type="number" step="any" min="0" value={maxPoints} style={{ width: 100 }}
            onChange={(e) => setMaxPoints(e.target.value)} />
        </label>

        <button type="submit">Add question</button>
        {message && <p>{message}</p>}
      </form>
    </div>
  )
}