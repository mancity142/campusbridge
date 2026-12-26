import { createServerClient } from '@supabase/ssr'
import type { User } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import type { Role } from '@/lib/supabase'

// Server-side Supabase client. It uses the signed-in user's cookies, so
// Row Level Security checks still apply. Never use the service role key here.
export async function createServerSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Server Components cannot set cookies. `proxy.ts` refreshes the
            // session cookies on each request instead.
          }
        },
      },
    }
  )
}

export type ServerSupabaseClient = Awaited<ReturnType<typeof createServerSupabase>>

export interface SessionProfile {
  id: string
  email: string
  role: Role
  is_profile_complete: boolean
}

// Reads the signed-in user and their profile role from the database.
// The role always comes from `profiles.role`, never from the client.
export async function getSessionProfile() {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { supabase, user: null as User | null, profile: null as SessionProfile | null }
  }

  const { data } = await supabase
    .from('profiles')
    .select('id, email, role, is_profile_complete')
    .eq('id', user.id)
    .maybeSingle()

  return { supabase, user: user as User, profile: (data as SessionProfile | null) }
}

type ApiAuthResult =
  | {
      ok: true
      supabase: ServerSupabaseClient
      user: User
      profile: SessionProfile
    }
  | { ok: false; status: 401 | 403; error: string }

export type ApiAuthSuccess = Extract<ApiAuthResult, { ok: true }>

// Use this at the top of every privileged route handler.
// It returns 401 when there is no session, 403 when the role is wrong.
export async function requireApiRole(roles: Role[]): Promise<ApiAuthResult> {
  const { supabase, user, profile } = await getSessionProfile()

  if (!user) {
    return { ok: false, status: 401, error: 'You must sign in first.' }
  }
  if (!profile) {
    return { ok: false, status: 403, error: 'Your profile is not set up.' }
  }
  if (!roles.includes(profile.role)) {
    return { ok: false, status: 403, error: 'You do not have access to this action.' }
  }

  return { ok: true, supabase, user, profile }
}

type CommunityAdminResult =
  | { ok: true }
  | { ok: false; status: 403 | 500; error: string }

// Returns ok when the user is a system_admin or a community admin for the
// given community.
export async function requireCommunityAdmin(
  supabase: ServerSupabaseClient,
  communityId: string,
  userId: string,
  role: Role
): Promise<CommunityAdminResult> {
  if (role === 'system_admin') return { ok: true }

  const { data, error } = await supabase
    .from('community_members')
    .select('role')
    .eq('community_id', communityId)
    .eq('profile_id', userId)
    .maybeSingle()

  if (error) {
    return { ok: false, status: 500, error: 'Could not check your membership.' }
  }
  if (!data || data.role !== 'admin') {
    return {
      ok: false,
      status: 403,
      error: 'Only a community admin can do this action.',
    }
  }
  return { ok: true }
}
