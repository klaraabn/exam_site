import { createClient } from '@supabase/supabase-js' //lets other files use it

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,      //reads the values from my .env.local
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)