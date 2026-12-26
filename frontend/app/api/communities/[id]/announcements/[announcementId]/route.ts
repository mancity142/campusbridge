import { NextResponse } from 'next/server'
import { requireApiRole, requireCommunityAdmin } from '@/lib/supabase/server'
import { isValidUuid } from '@/lib/validation'

type Params = { params: Promise<{ id: string; announcementId: string }> }

async function checkAccess(
  auth: Extract<Awaited<ReturnType<typeof requireApiRole>>, { ok: true }>,
  id: string,
  announcementId: string
) {
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Community id is not valid.' }, { status: 400 })
  }
  if (!isValidUuid(announcementId)) {
    return NextResponse.json({ error: 'Announcement id is not valid.' }, { status: 400 })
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
  return null
}

// PATCH /api/communities/[id]/announcements/[announcementId]
// Body: { is_pinned: boolean }
// Only a community admin or a system_admin can pin or unpin an announcement.
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id, announcementId } = await params
  const failed = await checkAccess(auth, id, announcementId)
  if (failed) return failed

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const isPinned = (body as { is_pinned?: unknown } | null)?.is_pinned
  if (typeof isPinned !== 'boolean') {
    return NextResponse.json({ error: 'is_pinned must be true or false.' }, { status: 400 })
  }

  const { data, error } = await auth.supabase
    .from('announcements')
    .update({ is_pinned: isPinned })
    .eq('id', announcementId)
    .eq('community_id', id)
    .select('id')

  if (error) {
    return NextResponse.json({ error: 'Could not update the announcement.' }, { status: 500 })
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true })
}

// DELETE /api/communities/[id]/announcements/[announcementId]
// Only a community admin or a system_admin can delete an announcement.
export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id, announcementId } = await params
  const failed = await checkAccess(auth, id, announcementId)
  if (failed) return failed

  const { data, error } = await auth.supabase
    .from('announcements')
    .delete()
    .eq('id', announcementId)
    .eq('community_id', id)
    .select('id')

  if (error) {
    return NextResponse.json({ error: 'Could not delete the announcement.' }, { status: 500 })
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true })
}
