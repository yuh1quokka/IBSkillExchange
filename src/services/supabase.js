
import { createClient } from '@supabase/supabase-js';

import { auth } from './firebase';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    accessToken: async () => {
      return (await auth.currentUser?.getIdToken(false)) ?? null;
    }
  }
);
