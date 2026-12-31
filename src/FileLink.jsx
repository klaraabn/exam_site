import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// private files need a temporary signed link (valid 1 hour)
export default function FileLink({ bucket, path, label }) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    supabase.storage.from(bucket).createSignedUrl(path, 3600)
      .then(({ data }) => setUrl(data?.signedUrl))
  }, [bucket, path])

  return url ? <a href={url} target="_blank">{label}</a> : 'Loading file...'
}
