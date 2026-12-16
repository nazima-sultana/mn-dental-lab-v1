import { createClient } from '@supabase/supabase-js';

// Public (publishable) keys — safe to ship in browser code. Write access is
// enforced by Row Level Security: only the owner email can save content.
export const SUPABASE_URL = 'https://fcscrmkujjzssmkzlohq.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ac5oiulZdR6nrjJLKb8Mog_M0_cLTsI';

// Only this email can edit the website (must match the RLS policy in Supabase).
export const OWNER_EMAIL = 'contact.mndentallab@gmail.com';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
