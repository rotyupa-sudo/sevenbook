
import { createClient } from
"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://pnftwbhnztaitkhsvmhc.supabase.co";
const supabaseKey = "sb_publishable_mXKqRgQtLRAhtguUsmQL2w_NjRtLvsq";

export const supabase = createClient(
    supabaseUrl,
    supabaseKey
);
