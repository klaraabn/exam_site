import { useState } from 'react'
import { supabase } from './supabaseClient'

export default function CreateAssessment({ onCreated }) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState('exam')
  const [timeLimit, setTimeLimit] = useState('')
  const [startAt, setStartAt] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [layout, setLayout] = useState('single_page')
  const [freeNavigation, setFreeNavigation] = useState(true)
  const [message, setMessage] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    const { error } = await supabase.from('assessments').insert({
      title,
      type,
      time_limit: timeLimit ? Number(timeLimit) : null,
      start_at: startAt ? new Date(startAt).toISOString() : null,
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      layout,
      free_navigation: freeNavigation,
    })
    setMessage(error ? error.message : 'Assessment created')
    if (!error) { setTitle(''); onCreated?.() }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Create assessment</h2>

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

      <button type="submit">Create</button>
      {message && <p>{message}</p>}
    </form>
  )
}