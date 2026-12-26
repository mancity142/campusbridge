import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { validateCommunityInput } from '@/lib/validation'

// POST /api/communities
// Body: { name: string, description?: string, category: string }
// Any signed-in user can request a new community. The creator is added as
// the community admin. The community stays pending until a system_admin
// approves it.
export async function POST(request: Request) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const result = validateCommunityInput((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const input = result.value

  const { data, error } = await auth.supabase
    .from('communities')
    .insert({
      name: input.name,
      description: input.description,
      type: 'general',
      category: input.category,
      created_by: auth.user.id,
      status: 'pending',
      is_active: false,
      banner_index: Math.floor(Math.random() * 8),
    })
    .select('id')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not create the community.' }, { status: 500 })
  }

  const { error: memberError } = await auth.supabase
    .from('community_members')
    .insert({
      community_id: data.id,
      profile_id: auth.user.id,
      role: 'admin',
    })

  if (memberError) {
    return NextResponse.json(
      { error: 'Community created, but the owner membership could not be added.' },
      { status: 500 }
    )
  }

  return NextResponse.json({ ok: true, id: data.id })
}
