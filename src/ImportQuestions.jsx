import { useState } from 'react'
import { supabase } from './supabaseClient'

// prompt to paste into Claude, so it answers in the exact format below
const PROMPT = `Write questions for my students as a JSON array only (no other text).
Each item is one of:
{"type": "mcq", "text": "question", "points": 1, "choices": [{"text": "answer", "correct": true}, {"text": "answer", "correct": false}]}
{"type": "multi", "text": "question with several correct answers", "points": 2, "choices": [{"text": "answer", "correct": true}, {"text": "answer", "correct": true}, {"text": "answer", "correct": false}]}
{"type": "numeric", "text": "question", "points": 2, "answer": 2.33, "tolerance": 0.01}
{"type": "photo", "text": "instruction for the photo of their work", "points": 5}
Optional "explanation" on every question: a short explanation of the correct answer, shown to students in the correction.
Optional "svg" on a question, or on a choice, for a diagram: complete SVG code with a viewBox, black lines on white, no scripts. Example choice: {"text": "Diagram A", "svg": "<svg ...>...</svg>", "correct": false}
MCQ: exactly one correct choice, and the correct one should not always be first or the longest.
Topic and number of questions: `

// check one question; returns an error message or null
function checkQuestion(q, i) {
  const n = `Question ${i + 1}`
  if (!q || typeof q !== 'object') return `${n}: not an object`
  if (!['mcq', 'multi', 'numeric', 'photo'].includes(q.type)) return `${n}: type must be mcq, multi, numeric or photo`
  if (!q.text || typeof q.text !== 'string') return `${n}: missing "text"`
  if (q.points !== undefined && (typeof q.points !== 'number' || q.points < 0)) return `${n}: "points" must be a number`
  if (q.type === 'mcq' || q.type === 'multi') {
    if (!Array.isArray(q.choices) || q.choices.length < 2) return `${n}: needs at least 2 choices`
    if (q.choices.some((c) => !c.text)) return `${n}: every choice needs "text"`
    const correct = q.choices.filter((c) => c.correct === true).length
    if (q.type === 'mcq' && correct !== 1) return `${n}: needs exactly one correct choice`
    if (q.type === 'multi' && correct < 1) return `${n}: needs at least one correct choice`
  }
  if (q.type === 'numeric' && typeof q.answer !== 'number') return `${n}: "answer" must be a number`
  if (q.svg !== undefined && !String(q.svg).trim().startsWith('<svg')) return `${n}: "svg" must start with <svg`
  if ((q.type === 'mcq' || q.type === 'multi') && q.choices.some((c) => c.svg !== undefined && !String(c.svg).trim().startsWith('<svg'))) return `${n}: a choice's "svg" must start with <svg`
  return null
}

export default function ImportQuestions({ assessmentId, onImported }) {
  const [open, setOpen] = useState(false)
  const [json, setJson] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function copyPrompt() {
    await navigator.clipboard.writeText(PROMPT)
    setMessage('Prompt copied. Paste it into Claude and add your topic at the end.')
  }

  async function handleImport() {
    // 1. read the JSON (Claude sometimes wraps it in ```json ... ```)
    let list
    try {
      const cleaned = json.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim()
      list = JSON.parse(cleaned)
    } catch {
      setMessage('This is not valid JSON. Copy only the array, from [ to ].')
      return
    }
    if (!Array.isArray(list) || list.length === 0) {
      setMessage('The JSON must be a list: [ {...}, {...} ]')
      return
    }

    // 2. check every question before saving anything
    for (let i = 0; i < list.length; i++) {
      const error = checkQuestion(list[i], i)
      if (error) { setMessage(error); return }
    }

    // 3. save them one by one, in order
    setBusy(true)
    for (let i = 0; i < list.length; i++) {
      const q = list[i]
      setMessage(`Importing ${i + 1} / ${list.length}...`)

      const { data: saved, error } = await supabase.from('questions').insert({
        assessment_id: assessmentId,
        text: q.text,
        type: q.type,
        points: q.points ?? 1,
        correct_number: q.type === 'numeric' ? q.answer : null,
        tolerance: q.type === 'numeric' ? (q.tolerance ?? 0) : 0,
        image: q.svg ? String(q.svg).trim() : null,
        explanation: q.explanation ? String(q.explanation) : null,
      }).select().single()

      if (error) { setMessage(`Question ${i + 1}: ${error.message}`); setBusy(false); onImported?.(); return }

      if (q.type === 'mcq' || q.type === 'multi') {
        const { error: choiceError } = await supabase.from('choices').insert(
          q.choices.map((c) => ({
            question_id: saved.id,
            text: String(c.text),
            is_correct: c.correct === true,
            image: c.svg ? String(c.svg).trim() : null,
          }))
        )
        if (choiceError) { setMessage(`Question ${i + 1}: ${choiceError.message}`); setBusy(false); onImported?.(); return }
      }
    }

    setBusy(false)
    setJson('')
    setMessage(`${list.length} questions imported`)
    onImported?.()
  }

  if (!open) {
    return <button onClick={() => setOpen(true)}>Import questions</button>
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleImport() }}>
      <h3>Import questions</h3>
      <p>1. Copy the prompt, paste it into Claude, and add your topic and number of questions.</p>
      <div><button type="button" onClick={copyPrompt}>Copy prompt for Claude</button></div>
      <p>2. Paste Claude's answer here:</p>
      <textarea rows={10} placeholder='[ { "type": "mcq", "text": "...", ... } ]'
        value={json} onChange={(e) => setJson(e.target.value)} required />
      <div>
        <button type="submit" disabled={busy}>{busy ? 'Importing...' : 'Import'}</button>
        <button type="button" onClick={() => setOpen(false)}>Close</button>
      </div>
      {message && <p>{message}</p>}
    </form>
  )
}
