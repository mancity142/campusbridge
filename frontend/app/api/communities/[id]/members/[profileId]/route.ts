import { NextResponse } from 'next/server'
import { requireApiRole, requireCommunityAdmin } from '@/lib/supabase/server'
import { isCommunityMemberRole, isValidUuid } from '@/lib/validation'

type Params = { params: Promise<{ id: string; profileId: string }> }

async function countAdmins(
  auth: Extract<Awaited<ReturnType<typeof requireApiRole>>, { ok: true }>,
  communityId: string
) {
  return auth.supabase
    .from('community_members')
    .select('profile_id', { count: 'exact', head: true })
    .eq('community_id', communityId)
    .eq('role', 'admin')
}

// PATCH /api/communities/[id]/members/[profileId]
// Body: { role: 'admin' | 'member' }
// Only a community admin or a system_admin can change a member role. You
// cannot change your own role, and the last community admin cannot be demoted.
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id, profileId } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Community id is not valid.' }, { status: 400 })
  }
  if (!isValidUuid(profileId)) {
    return NextResponse.json({ error: 'Member id is not valid.' }, { status: 400 })
  }

  const admin = await requireCommunityAdmin(
    auth.supabase,
    id,
    auth.user.id,
    auth.profile.role
  )
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const role = (body as { role?: unknown } | null)?.role
  if (!isCommunityMemberRole(role)) {
    return NextResponse.json({ error: 'Role must be admin or member.' }, { status: 400 })
  }
  if (profileId === auth.user.id) {
    return NextResponse.json({ error: 'You cannot change your own role.' }, { status: 400 })
  }

  const { data: member, error: memberError } = await auth.supabase
    .from('community_members')
    .select('profile_id, role')
    .eq('community_id', id)
    .eq('profile_id', profileId)
    .maybeSingle()

  if (memberError) {
    return NextResponse.json({ error: 'Could not check the member.' }, { status: 500 })
  }
  if (!member) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 })
  }

  if (member.role === 'admin' && role !== 'admin') {
    const { count, error: countError } = await countAdmins(auth, id)
    if (countError) {
      return NextResponse.json(
        { error: 'Could not count the community admins.' },
        { status: 500 }
      )
    }
    if ((count ?? 0) <= 1) {
      return NextResponse.json(
        { error: 'You cannot remove the last community admin.' },
        { status: 400 }
      )
    }
  }

  const { error: updateError } = await auth.supabase
    .from('community_members')
    .update({ role })
    .eq('community_id', id)
    .eq('profile_id', profileId)

  if (updateError) {
    return NextResponse.json({ error: 'Could not update the member role.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, role })
}

// DELETE /api/communities/[id]/members/[profileId]
// Only a community admin or a system_admin can remove a member. The last
// community admin cannot be removed.
export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id, profileId } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Community id is not valid.' }, { status: 400 })
  }
  if (!isValidUuid(profileId)) {
    return NextResponse.json({ error: 'Member id is not valid.' }, { status: 400 })
  }

  const admin = await requireCommunityAdmin(
    auth.supabase,
    id,
    auth.user.id,
    auth.profile.role
  )
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status })
  }

  if (profileId === auth.user.id) {
    return NextResponse.json(
      { error: 'You cannot remove yourself here.' },
      { status: 400 }
    )
  }

  const { data: member, error: memberError } = await auth.supabase
    .from('community_members')
    .select('profile_id, role')
    .eq('community_id', id)
    .eq('profile_id', profileId)
    .maybeSingle()

  if (memberError) {
    return NextResponse.json({ error: 'Could not check the member.' }, { status: 500 })
  }
  if (!member) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 })
  }

  if (member.role === 'admin') {
    const { count, error: countError } = await countAdmins(auth, id)
    if (countError) {
      return NextResponse.json(
        { error: 'Could not count the community admins.' },
        { status: 500 }
      )
    }
    if ((count ?? 0) <= 1) {
      return NextResponse.json(
        { error: 'You cannot remove the last community admin.' },
        { status: 400 }
      )
    }
  }

  const { error: deleteError } = await auth.supabase
    .from('community_members')
    .delete()
    .eq('community_id', id)
    .eq('profile_id', profileId)

  if (deleteError) {
    return NextResponse.json({ error: 'Could not remove the member.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
