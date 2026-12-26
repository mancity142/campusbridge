import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isValidUuid, validateCommunityDecision } from '@/lib/validation'

// PATCH /api/admin/communities/[id]
// Body: { action: 'approve' | 'reject' }
// Only a system_admin can approve or reject a pending general community.
// The owner gets a notification about the decision.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['system_admin'])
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

  const result = validateCommunityDecision((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const action = result.value.action

  const { data: community, error: communityError } = await auth.supabase
    .from('communities')
    .select('id, created_by, status, type')
    .eq('id', id)
    .maybeSingle()

  if (communityError) {
    return NextResponse.json({ error: 'Could not check the community.' }, { status: 500 })
  }
  if (!community) {
    return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
  }
  if (community.type !== 'general') {
    return NextResponse.json(
      { error: 'Only general communities need approval.' },
      { status: 400 }
    )
  }
  if (community.status !== 'pending') {
    return NextResponse.json(
      { error: 'This community is already reviewed.' },
      { status: 400 }
    )
  }

  const approved = action === 'approve'
  const status = approved ? 'approved' : 'rejected'

  const { data: updated, error: updateError } = await auth.supabase
    .from('communities')
    .update({ status, is_active: approved })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')

  if (updateError || !updated || updated.length === 0) {
    return NextResponse.json({ error: 'Could not update the community.' }, { status: 500 })
  }

  if (community.created_by) {
    await auth.supabase.from('notifications').insert({
      profile_id: community.created_by,
      type: approved ? 'community_approved' : 'community_rejected',
      title: approved ? 'Community approved!' : 'Community request rejected',
      body: approved
        ? 'Your community request has been approved.'
        : 'Your community request was not approved.',
      is_read: false,
      related_id: id,
    })
  }

  return NextResponse.json({ ok: true, status })
}
