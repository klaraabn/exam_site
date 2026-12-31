import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import CreateAssessment from './CreateAssessment'
import QuestionEditor from './QuestionEditor'
import Results from './Results'

export default function TeacherDashboard() {
  const [assessments, setAssessments] = useState([])
  const [selected, setSelected] = useState(null)
  const [mode, setMode] = useState('questions')   // 'questions' or 'results'
  const [refresh, setRefresh] = useState(0)
  const [message, setMessage] = useState('')

  useEffect(() => {
    supabase.from('assessments').select('*').order('id', { ascending: false })
      .then(({ data }) => setAssessments(data ?? []))
  }, [refresh])

  if (selected && mode === 'questions') {
    return <QuestionEditor assessment={selected} onBack={() => setSelected(null)} />
  }
  if (selected && mode === 'results') {
    return <Results assessment={selected} onBack={() => setSelected(null)} />
  }

  function open(a, m) {
    setSelected(a)
    setMode(m)
  }

  // remove every file stored in one folder of a bucket
  async function emptyFolder(bucket, folder) {
    const { data } = await supabase.storage.from(bucket).list(folder, { limit: 1000 })
    const paths = (data ?? []).map((f) => `${folder}/${f.name}`)
    if (paths.length) await supabase.storage.from(bucket).remove(paths)
  }

  async function deleteAssessment(a) {
    const { count } = await supabase.from('submissions')
      .select('id', { count: 'exact', head: true }).eq('assessment_id', a.id)
    const warning = count ? `${count} student attempt(s) and their answers will be deleted too. ` : ''
    if (!window.confirm(`Delete "${a.title}"? ${warning}This cannot be undone.`)) return

    setMessage(`Deleting "${a.title}"...`)

    // files first: the attachment, question pictures, and students' answer photos
    const { data: subs } = await supabase.from('submissions').select('id').eq('assessment_id', a.id)
    await emptyFolder('assessment-files', String(a.id))
    await emptyFolder('question-images', String(a.id))
    for (const sub of subs ?? []) await emptyFolder('answer-photos', String(sub.id))

    // then the row: questions, choices, assignments, attempts and answers go with it (on delete cascade)
    const { error } = await supabase.from('assessments').delete().eq('id', a.id)
    setMessage(error ? `Delete failed: ${error.message}` : `"${a.title}" deleted`)
    setRefresh((r) => r + 1)
  }

  return (
    <div>
      <CreateAssessment onCreated={() => setRefresh((r) => r + 1)} />

      <h2>Your assessments</h2>
      {message && <p>{message}</p>}
      <ul className="list">
        {assessments.map((a) => (
          <li key={a.id}>
            {a.title} ({a.type}){' '}
            <button onClick={() => open(a, 'questions')}>Questions</button>
            <button onClick={() => open(a, 'results')}>Results</button>
            <button className="danger-btn" onClick={() => deleteAssessment(a)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  )
}