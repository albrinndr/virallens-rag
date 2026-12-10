import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY!;

// Admin client bypasses Row Level Security (RLS)
export const supabaseAdmin = createClient(supabaseUrl, supabaseSecretKey);
