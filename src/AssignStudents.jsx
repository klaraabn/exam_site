import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

export default function AssignStudents({ assessmentId }) {
  const [students, setStudents] = useState([])
  const [assigned, setAssigned] = useState([])   // ids of students who can see it
  const [refresh, setRefresh] = useState(0)

  // load all students
  useEffect(() => {
    supabase.from('profiles').select('id, name, email')
      .eq('role', 'student').order('name')
      .then(({ data }) => setStudents(data ?? []))
  }, [])

  // load who is assigned to this assessment
  useEffect(() => {
    supabase.from('assignments').select('user_id')
      .eq('assessment_id', assessmentId)
      .then(({ data }) => setAssigned((data ?? []).map((a) => a.user_id)))
  }, [assessmentId, refresh])

  // checked → remove the row; unchecked → add a row
  async function toggle(studentId, isAssigned) {
    if (isAssigned) {
      await supabase.from('assignments').delete()
        .eq('assessment_id', assessmentId).eq('user_id', studentId)
    } else {
      await supabase.from('assignments')
        .insert({ assessment_id: assessmentId, user_id: studentId })
    }
    setRefresh((r) => r + 1)
  }

  return (
    <div>
      <h3>Students who can see this</h3>
      {students.length === 0 && <p>No students yet</p>}
      {students.map((s) => {
        const isAssigned = assigned.includes(s.id)
        return (
          <label key={s.id} style={{ display: 'block' }}>
            <input type="checkbox" checked={isAssigned}
              onChange={() => toggle(s.id, isAssigned)} />
            {s.name} ({s.email})
          </label>
        )
      })}
    </div>
  )
}