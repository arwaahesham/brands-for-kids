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
        { error: 'Permission denied: only active administrators can delete users.', code: 'FORBIDDEN' },
        403
      )
    }

    const body = await req.json()
    const targetUserId = String(body?.user_id ?? '').trim()

    if (!targetUserId) {
      return jsonResponse({ error: 'Target user_id is required.', code: 'INVALID_USER_ID' }, 400)
    }

    if (targetUserId === caller.id) {
      return jsonResponse(
        { error: 'You cannot delete your own administrator account.', code: 'CANNOT_DELETE_SELF' },
        400
      )
    }

    const { data: targetProfile } = await adminClient
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', targetUserId)
      .maybeSingle()

    if (targetProfile?.role === 'admin' && targetProfile?.is_active) {
      const { count } = await adminClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'admin')
        .eq('is_active', true)
        .neq('id', targetUserId)

      if ((count ?? 0) === 0) {
        return jsonResponse(
          { error: 'Cannot delete the last active administrator.', code: 'LAST_ADMIN' },
          400
        )
      }
    }

    // 1) Detach the user from everything they created (products, orders, history,
    //    stock movements, uploaded images) so no foreign key can block the deletion.
    //    Requires migration 20261206_team_delete_fix_and_order_templates.sql
    const { error: prepError } = await adminClient.rpc('prepare_user_deletion', {
      p_user_id: targetUserId,
    })
    if (prepError) {
      console.error('prepare_user_deletion failed:', prepError.message)
    }

    // 2) Delete from Supabase Auth (cascades to public.profiles via FK ON DELETE CASCADE)
    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(targetUserId)
    if (authDeleteError && !authDeleteError.message?.toLowerCase().includes('not found')) {
      console.error('auth.admin.deleteUser failed:', authDeleteError.message)

      // Last resort: the account cannot be removed, so at least lock it out
      // instead of leaving it active, and tell the admin clearly.
      await adminClient.from('profiles').update({ is_active: false }).eq('id', targetUserId)
      await adminClient.auth.admin.updateUserById(targetUserId, { ban_duration: '876000h' })

      return jsonResponse({
        success: true,
        deactivated_only: true,
        deleted_user_id: null,
        user_id: targetUserId,
        warning: authDeleteError.message,
        hint: prepError
          ? 'Run the SQL migration 20261206_team_delete_fix_and_order_templates.sql in Supabase.'
          : undefined,
      })
    }

    // 3) Ensure profile row is also removed if no auth.users row existed
    const { error: profDeleteError } = await adminClient
      .from('profiles')
      .delete()
      .eq('id', targetUserId)

    if (profDeleteError) {
      return jsonResponse({ error: profDeleteError.message, code: 'PROFILE_DELETE_FAILED' }, 500)
    }

    return jsonResponse({ success: true, deleted_user_id: targetUserId })
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error.', code: 'SERVER_ERROR' },
      500
    )
  }
})
