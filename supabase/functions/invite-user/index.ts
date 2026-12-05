import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse(
        { error: 'Server environment is missing Supabase configuration.', code: 'SERVER_CONFIG' },
        500
      )
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Missing authorization header.', code: 'UNAUTHORIZED' }, 401)
    }

    // 1. Verify caller identity via their JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const {
      data: { user: caller },
      error: callerError,
    } = await userClient.auth.getUser()

    if (callerError || !caller) {
      return jsonResponse({ error: 'Invalid or expired session.', code: 'UNAUTHORIZED' }, 401)
    }

    // 2. Verify caller is an active Admin using service role
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: callerProfile, error: profError } = await adminClient
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', caller.id)
      .maybeSingle()

    if (profError || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse(
        { error: 'Only active administrators can invite team members.', code: 'FORBIDDEN' },
        403
      )
    }

    // 3. Parse & validate request payload
    const body = await req.json()
    const email = String(body?.email || '').trim().toLowerCase()
    const fullName = String(body?.full_name || '').trim() || email.split('@')[0] || 'Team Member'
    const role = String(body?.role || 'moderator').trim().toLowerCase()
    const redirectTo = typeof body?.redirect_to === 'string' ? body.redirect_to.trim() : undefined

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Please provide a valid email address.', code: 'INVALID_EMAIL' }, 400)
    }

    if (role !== 'admin' && role !== 'moderator') {
      return jsonResponse({ error: 'Invalid role. Must be admin or moderator.', code: 'INVALID_ROLE' }, 400)
    }

    // 4. Prevent duplicate email invitations
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id, email')
      .ilike('email', email)
      .maybeSingle()

    if (existingProfile) {
      return jsonResponse(
        { error: 'A staff member with this email already exists.', code: 'EMAIL_EXISTS' },
        409
      )
    }

    // 5. Send invitation email via Supabase Auth Admin API
    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      {
        data: { full_name: fullName, role },
        ...(redirectTo ? { redirectTo } : {}),
      }
    )

    if (inviteError) {
      const msg = inviteError.message || 'Failed to send invitation.'
      const lower = msg.toLowerCase()
      if (lower.includes('already') || lower.includes('registered') || lower.includes('exists')) {
        return jsonResponse(
          { error: 'A user with this email address already exists.', code: 'EMAIL_EXISTS' },
          409
        )
      }
      return jsonResponse({ error: msg, code: 'INVITE_FAILED' }, 400)
    }

    // 6. Ensure profile record exists with exact assigned role & active status
    if (inviteData?.user?.id) {
      await adminClient.from('profiles').upsert(
        {
          id: inviteData.user.id,
          email,
          full_name: fullName,
          role,
          is_active: true,
        },
        { onConflict: 'id' }
      )
    }

    return jsonResponse({
      success: true,
      user: {
        id: inviteData?.user?.id,
        email,
        full_name: fullName,
        role,
      },
    })
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error.', code: 'SERVER_ERROR' },
      500
    )
  }
})
