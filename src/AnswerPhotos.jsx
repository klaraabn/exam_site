import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// all the photos of one answer (old answers have one photo_url, new ones a photo_urls list)
export function photosOf(answer) {
  if (answer?.photo_urls?.length) return answer.photo_urls
  return answer?.photo_url ? [answer.photo_url] : []
}

// small previews of private photos; click one to open it full size.
// onRemove is optional: when given, each photo gets a Remove button.
export default function AnswerPhotos({ paths, onRemove }) {
  const [urls, setUrls] = useState({})   // { path: signed url }
  const key = paths.join('|')

  useEffect(() => {
    if (!paths.length) return
    supabase.storage.from('answer-photos').createSignedUrls(paths, 3600)
      .then(({ data }) => {
        const map = {}
        for (const item of data ?? []) if (item.signedUrl) map[item.path] = item.signedUrl
        setUrls(map)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!paths.length) return null

  return (
    <div className="thumbs">
      {paths.map((p, i) => (
        <div key={p} className="thumb">
          {urls[p]
            ? <a href={urls[p]} target="_blank"><img src={urls[p]} alt={`Photo ${i + 1}`} /></a>
            : <span className="hint">Loading...</span>}
          <span className="hint">Photo {i + 1}</span>
          {onRemove && (
            <button type="button" className="link" onClick={() => onRemove(p)}>Remove</button>
          )}
        </div>
      ))}
    </div>
  )
}
