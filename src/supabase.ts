import { createClient } from '@supabase/supabase-js';

// Public (publishable) keys — safe to ship in browser code. Write access is
// enforced by Row Level Security: only the owner email can save content.
export const SUPABASE_URL = 'https://fcscrmkujjzssmkzlohq.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ac5oiulZdR6nrjJLKb8Mog_M0_cLTsI';

// Owner account. Only this account can edit the website (must match the RLS
// policy in Supabase). The owner only types the password; it is checked by
// Supabase, not stored in this code. Password reset links go to this inbox.
export const OWNER_EMAIL = 'mndental5@gmail.com';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
