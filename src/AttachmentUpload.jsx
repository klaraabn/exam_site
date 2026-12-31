import { useState } from 'react'
import { supabase } from './supabaseClient'
import FileLink from './FileLink'

export default function AttachmentUpload({ assessment }) {
  const [path, setPath] = useState(assessment.attachment_path)
  const [message, setMessage] = useState('')

  async function upload(file) {
    if (!file) return
    setMessage('Uploading...')
    // keep the file name safe for storage (no spaces or special characters)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const newPath = `${assessment.id}/${Date.now()}-${safeName}`

    const { error } = await supabase.storage.from('assessment-files').upload(newPath, file)
    if (error) { setMessage(`Upload failed: ${error.message}`); return }

    const { error: saveError } = await supabase.from('assessments')
      .update({ attachment_path: newPath }).eq('id', assessment.id)
    if (saveError) { setMessage(`Not saved: ${saveError.message}`); return }

    setPath(newPath)
    setMessage('File attached')
  }

  return (
    <div>
      <h3>Attached file</h3>
      {path
        ? <p><FileLink bucket="assessment-files" path={path} label="Open attached file" /></p>
        : <p>No file attached</p>}
      <input type="file" accept="application/pdf,image/*"
        onChange={(e) => upload(e.target.files[0])} />
      {message && <p>{message}</p>}
    </div>
  )
}
