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

  return (
    <div>
      <CreateAssessment onCreated={() => setRefresh((r) => r + 1)} />

      <h2>Your assessments</h2>
      <ul className="list">
        {assessments.map((a) => (
          <li key={a.id}>
            {a.title} ({a.type}){' '}
            <button onClick={() => open(a, 'questions')}>Questions</button>
            <button onClick={() => open(a, 'results')}>Results</button>
          </li>
        ))}
      </ul>
    </div>
  )
}