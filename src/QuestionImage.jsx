import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// shows a question's or a choice's image. "value" is either:
//  - SVG code (a diagram, e.g. made by Claude), shown through <img> so no script inside it can run
//  - "storage:<path>" for a picture uploaded to the private question-images bucket
export default function QuestionImage({ value, maxWidth = 360, maxHeight = 300 }) {
  const isStorage = value?.startsWith('storage:')
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (!isStorage) return
    supabase.storage.from('question-images')
      .createSignedUrl(value.slice('storage:'.length), 3600)
      .then(({ data }) => setUrl(data?.signedUrl))
  }, [value, isStorage])

  if (!value) return null
  const src = isStorage
    ? url
    : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(value)}`
  if (!src) return <p>Loading image...</p>

  return (
    // fits inside maxWidth x maxHeight, keeps its proportions, never wider than the question box
    <img src={src} alt="" style={{
      display: 'block', width: '100%', maxWidth, maxHeight, height: 'auto',
      objectFit: 'contain', objectPosition: 'left center',
      margin: '8px 0', background: '#fff', borderRadius: 8,
    }} />
  )
}
