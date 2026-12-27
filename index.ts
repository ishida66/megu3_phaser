import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const authHeader = req.headers.get('Authorization') ?? '';

  if (!authHeader.startsWith('Bearer ')) {
    return json(401, { error: 'Missing authorization token' });
  }

  // 1. Identify caller using their own JWT
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } }
  });
  const { data: { user: caller }, error: callerError } = await userClient.auth.getUser();
  if (callerError || !caller) {
    return json(401, { error: 'Invalid session' });
  }

  // 2. Verify caller has role = 'admin' (using service role client to bypass RLS safely)
  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: roleRow, error: roleError } = await adminClient
    .from('megu_saves') // Adjust table name if your roles live elsewhere
    .select('role')
    .eq('user_id', caller.id)
    .maybeSingle();

  if (roleError || !roleRow || roleRow.role !== 'admin') {
    return json(403, { error: 'Admin access required' });
  }

  // 3. Validate input
  let payload: { targetUserId?: string; newPassword?: string };
  try {
    payload = await req.json();
  } catch {
    return json(400, { error: 'Invalid JSON body' });
  }

  const targetUserId = String(payload.targetUserId ?? '').trim();
  const newPassword = String(payload.newPassword ?? '');

  if (!targetUserId) return json(400, { error: 'targetUserId is required' });
  if (newPassword.length < 6) return json(400, { error: 'Password must be at least 6 characters' });

  // 4. Reset the target user's password
  const { error: updateError } = await adminClient.auth.admin.updateUserById(targetUserId, {
    password: newPassword
  });

  if (updateError) {
    return json(400, { error: updateError.message });
  }

  return json(200, { ok: true, userId: targetUserId });
});