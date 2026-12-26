import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isRole, isValidUuid } from '@/lib/validation'

// PATCH /api/admin/users/role
// Body: { userId: string, role: 'student' | 'faculty' | 'system_admin' }
// Only a system_admin can change a role. You cannot change your own role,
// and the last remaining system_admin cannot be demoted.
export async function PATCH(request: Request) {
  const auth = await requireApiRole(['system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const { userId, role } = (body ?? {}) as { userId?: unknown; role?: unknown }

  if (!isValidUuid(userId)) {
    return NextResponse.json({ error: 'userId must be a valid user id.' }, { status: 400 })
  }
  if (!isRole(role)) {
    return NextResponse.json(
      { error: 'Role must be student, faculty or system_admin.' },
      { status: 400 }
    )
  }
  if (userId === auth.user.id) {
    return NextResponse.json({ error: 'You cannot change your own role.' }, { status: 400 })
  }

  const { data: target, error: targetError } = await auth.supabase
    .from('profiles')
    .select('id, role')
    .eq('id', userId)
    .maybeSingle()

  if (targetError) {
    return NextResponse.json({ error: 'Could not check the user.' }, { status: 500 })
  }
  if (!target) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 })
  }

  if (target.role === 'system_admin' && role !== 'system_admin') {
    const { count, error: countError } = await auth.supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'system_admin')

    if (countError) {
      return NextResponse.json(
        { error: 'Could not count the system admins.' },
        { status: 500 }
      )
    }
    if ((count ?? 0) <= 1) {
      return NextResponse.json(
        { error: 'You cannot remove the last system admin.' },
        { status: 400 }
      )
    }
  }

  const { error } = await auth.supabase
    .from('profiles')
    .update({ role })
    .eq('id', userId)

  if (error) {
    return NextResponse.json({ error: 'Could not update the role.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
