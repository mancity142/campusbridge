import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isValidUuid, validateEventInput } from '@/lib/validation'

// POST /api/communities/[id]/events
// Body: event fields. Only a community admin or a system_admin can create
// an event for the community.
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

  const result = validateEventInput((body ?? {}) as Record<string, unknown>)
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

  if (auth.profile.role !== 'system_admin') {
    const { data: member, error: memberError } = await auth.supabase
      .from('community_members')
      .select('role')
      .eq('community_id', id)
      .eq('profile_id', auth.user.id)
      .maybeSingle()

    if (memberError) {
      return NextResponse.json({ error: 'Could not check your membership.' }, { status: 500 })
    }
    if (!member || member.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only a community admin can create events.' },
        { status: 403 }
      )
    }
  }

  const { data, error } = await auth.supabase
    .from('events')
    .insert({
      community_id: id,
      title: input.title,
      description: input.description,
      event_date: input.event_date,
      registration_deadline: input.registration_deadline,
      venue: input.venue,
      ktu_category: input.ktu_category,
      activity_level: input.activity_level,
      suggested_points: input.suggested_points,
      max_participants: input.max_participants,
      created_by: auth.user.id,
      banner_index: Math.floor(Math.random() * 8),
    })
    .select('id')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not create the event.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, id: data.id })
}
