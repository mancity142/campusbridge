import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isValidUuid, validateEventRegistrationInput } from '@/lib/validation'

// POST /api/communities/[id]/events/[eventId]/registrations
// Body: { action: 'register' | 'unregister' }
// A signed-in user can register for, or cancel from, an upcoming event.
// The server checks the event, the date, the deadline and the seat limit.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> }
) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id, eventId } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Community id is not valid.' }, { status: 400 })
  }
  if (!isValidUuid(eventId)) {
    return NextResponse.json({ error: 'Event id is not valid.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const result = validateEventRegistrationInput((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const action = result.value.action

  const { data: event, error: eventError } = await auth.supabase
    .from('events')
    .select('id, event_date, registration_deadline, max_participants')
    .eq('id', eventId)
    .eq('community_id', id)
    .maybeSingle()

  if (eventError) {
    return NextResponse.json({ error: 'Could not check the event.' }, { status: 500 })
  }
  if (!event) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  const now = new Date()

  if (event.event_date && new Date(event.event_date) < now) {
    return NextResponse.json(
      { error: 'This event has already happened.' },
      { status: 400 }
    )
  }

  if (action === 'unregister') {
    const { data: deleted, error: deleteError } = await auth.supabase
      .from('event_registrations')
      .delete()
      .eq('event_id', eventId)
      .eq('profile_id', auth.user.id)
      .select('event_id')

    if (deleteError) {
      return NextResponse.json(
        { error: 'Could not cancel your registration.' },
        { status: 500 }
      )
    }
    if (!deleted || deleted.length === 0) {
      return NextResponse.json(
        { error: 'You are not registered for this event.' },
        { status: 404 }
      )
    }

    return NextResponse.json({ ok: true, registered: false })
  }

  if (event.registration_deadline && new Date(event.registration_deadline) < now) {
    return NextResponse.json(
      { error: 'The registration deadline has passed.' },
      { status: 400 }
    )
  }

  const { data: existing, error: existingError } = await auth.supabase
    .from('event_registrations')
    .select('event_id')
    .eq('event_id', eventId)
    .eq('profile_id', auth.user.id)
    .maybeSingle()

  if (existingError) {
    return NextResponse.json(
      { error: 'Could not check your registration.' },
      { status: 500 }
    )
  }
  if (existing) {
    return NextResponse.json(
      { error: 'You are already registered for this event.' },
      { status: 400 }
    )
  }

  if (event.max_participants) {
    const { count, error: countError } = await auth.supabase
      .from('event_registrations')
      .select('event_id', { count: 'exact', head: true })
      .eq('event_id', eventId)

    if (countError) {
      return NextResponse.json(
        { error: 'Could not check the seat limit.' },
        { status: 500 }
      )
    }
    if ((count ?? 0) >= event.max_participants) {
      return NextResponse.json({ error: 'This event is full.' }, { status: 400 })
    }
  }

  const { error: insertError } = await auth.supabase
    .from('event_registrations')
    .insert({ event_id: eventId, profile_id: auth.user.id })

  if (insertError) {
    return NextResponse.json(
      { error: 'Could not register for the event.' },
      { status: 500 }
    )
  }

  return NextResponse.json({ ok: true, registered: true })
}
