import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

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

function isValidGmail(email: string) {
  return /^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(email.trim())
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Server configuration is incomplete.', code: 'SERVER_CONFIG_ERROR' }, 500)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Authentication required.', code: 'UNAUTHORIZED' }, 401)
    }

    // 1. Verify caller identity using the user JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const {
      data: { user: caller },
      error: callerError,
    } = await userClient.auth.getUser()

    if (callerError || !caller) {
      return jsonResponse({ error: 'Invalid or expired session.', code: 'UNAUTHORIZED' }, 401)
    }

    // 2. Verify caller is an active Admin in public.profiles using service role client
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: callerProfile, error: profError } = await adminClient
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', caller.id)
      .maybeSingle()

    if (profError || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse(
        { error: 'Permission denied: only active administrators can invite team members.', code: 'FORBIDDEN' },
        403
      )
    }

    // 3. Validate input payload
    const body = await req.json()
    const email = String(body?.email ?? '').trim().toLowerCase()
    const fullNameInput = String(body?.full_name ?? '').trim()
    const role = body?.role === 'admin' ? 'admin' : body?.role === 'moderator' ? 'moderator' : null
    const redirectTo = typeof body?.redirect_to === 'string' && body.redirect_to.startsWith('http')
      ? body.redirect_to
      : undefined

    if (!email || !isValidGmail(email)) {
      return jsonResponse(
        { error: 'Please provide a valid Gmail address (example@gmail.com).', code: 'INVALID_EMAIL' },
        400
      )
    }

    if (!role) {
      return jsonResponse({ error: 'Invalid role selected.', code: 'INVALID_ROLE' }, 400)
    }

    // 4. Prevent duplicate invitations / existing users
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('email', email)
      .maybeSingle()

    if (existingProfile) {
      return jsonResponse(
        { error: 'A team member with this email already exists.', code: 'DUPLICATE_EMAIL' },
        409
      )
    }

    const fullName = fullNameInput || email.split('@')[0]

    // 5. Invite user via Supabase Auth Admin API
    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: {
        full_name: fullName,
        needs_password_setup: true,
      },
      ...(redirectTo ? { redirectTo } : {}),
    })

    if (inviteError) {
      const msg = inviteError.message || 'Could not send invitation.'
      const isDuplicate =
        msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')
      return jsonResponse(
        { error: msg, code: isDuplicate ? 'DUPLICATE_EMAIL' : 'INVITE_FAILED' },
        isDuplicate ? 409 : 400
      )
    }

    const invitedUser = inviteData?.user
    if (!invitedUser?.id) {
      return jsonResponse({ error: 'Invitation did not return a user record.', code: 'INVITE_FAILED' }, 500)
    }

    // 6. Store trusted role in app_metadata and upsert public.profiles
    await adminClient.auth.admin.updateUserById(invitedUser.id, {
      app_metadata: { role },
    })

    const { error: upsertErr } = await adminClient.from('profiles').upsert(
      {
        id: invitedUser.id,
        full_name: fullName,
        email,
        role,
        is_active: true,
      },
      { onConflict: 'id' }
    )

    if (upsertErr) {
      return jsonResponse({ error: upsertErr.message, code: 'PROFILE_ERROR' }, 500)
    }

    return jsonResponse({
      success: true,
      user_id: invitedUser.id,
      email,
      role,
    })
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error.', code: 'SERVER_ERROR' },
      500
    )
  }
})
