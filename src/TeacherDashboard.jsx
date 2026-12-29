import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import CreateAssessment from './CreateAssessment'
import QuestionEditor from './QuestionEditor'

export default function TeacherDashboard() {
  const [assessments, setAssessments] = useState([])
  const [selected, setSelected] = useState(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    supabase.from('assessments').select('*').order('id', { ascending: false })
      .then(({ data }) => setAssessments(data ?? []))
  }, [refresh])

  if (selected) {
    return <QuestionEditor assessment={selected} onBack={() => setSelected(null)} />
  }

  return (
    <div>
      <CreateAssessment onCreated={() => setRefresh((r) => r + 1)} />

      <h2>Your assessments</h2>
      <ul>
        {assessments.map((a) => (
          <li key={a.id}>
            <button onClick={() => setSelected(a)}>{a.title} ({a.type})</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
