import { NextResponse } from 'next/server'
import { requireApiRole, requireCommunityAdmin } from '@/lib/supabase/server'
import { isValidUuid, validateAnnouncementInput } from '@/lib/validation'

// POST /api/communities/[id]/announcements
// Body: { title: string, content: string, expiresAt?: string }
// Only a community admin or a system_admin can post an announcement.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Community id is not valid.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const result = validateAnnouncementInput((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const input = result.value

  const { data: community, error: communityError } = await auth.supabase
    .from('communities')
    .select('id')
    .eq('id', id)
    .maybeSingle()

  if (communityError) {
    return NextResponse.json({ error: 'Could not check the community.' }, { status: 500 })
  }
  if (!community) {
    return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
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

  const { data, error } = await auth.supabase
    .from('announcements')
    .insert({
      community_id: id,
      title: input.title,
      content: input.content,
      created_by: auth.user.id,
      is_pinned: true,
      expires_at: input.expires_at,
    })
    .select('*')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not post the announcement.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, announcement: data })
}
