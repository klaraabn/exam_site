import { useState } from 'react'
import { supabase } from './supabaseClient'

// database time (UTC) -> value for a datetime-local input (your local time)
function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

export default function EditAssessment({ assessment, onSaved }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(assessment.title)
  const [type, setType] = useState(assessment.type)
  const [timeLimit, setTimeLimit] = useState(assessment.time_limit ?? '')
  const [startAt, setStartAt] = useState(toLocalInput(assessment.start_at))
  const [dueAt, setDueAt] = useState(toLocalInput(assessment.due_at))
  const [layout, setLayout] = useState(assessment.layout)
  const [freeNavigation, setFreeNavigation] = useState(assessment.free_navigation)
  const [message, setMessage] = useState('')

  async function handleSave(e) {
    e.preventDefault()
    const { data, error } = await supabase.from('assessments').update({
      title,
      type,
      time_limit: timeLimit ? Number(timeLimit) : null,
      start_at: startAt ? new Date(startAt).toISOString() : null,
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      layout,
      free_navigation: freeNavigation,
    }).eq('id', assessment.id).select().single()

    if (error) { setMessage(error.message); return }
    setMessage('Saved')
    onSaved?.(data)
  }

  if (!open) {
    return <button onClick={() => setOpen(true)}>Edit settings</button>
  }

  return (
    <form onSubmit={handleSave}>
      <h3>Edit settings</h3>

      <input placeholder="Title" value={title}
        onChange={(e) => setTitle(e.target.value)} required />

      <select value={type} onChange={(e) => setType(e.target.value)}>
        <option value="exam">Exam</option>
        <option value="homework">Homework</option>
      </select>

      <input type="number" placeholder="Time limit (minutes)" value={timeLimit}
        onChange={(e) => setTimeLimit(e.target.value)} />

      <label>Start <input type="datetime-local" value={startAt}
        onChange={(e) => setStartAt(e.target.value)} /></label>

      <label>Due <input type="datetime-local" value={dueAt}
        onChange={(e) => setDueAt(e.target.value)} /></label>

      <select value={layout} onChange={(e) => setLayout(e.target.value)}>
        <option value="single_page">All questions on one page</option>
        <option value="one_per_page">One question per page</option>
      </select>

      <label>
        <input type="checkbox" checked={freeNavigation}
          onChange={(e) => setFreeNavigation(e.target.checked)} />
        Free navigation
      </label>

      <div>
        <button type="submit">Save</button>
        <button type="button" onClick={() => setOpen(false)}>Close</button>
      </div>
      {message && <p>{message}</p>}
    </form>
  )
}
