import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { validateDepartmentInput } from '@/lib/validation'

// POST /api/admin/departments
// Body: { name: string, code: string }
// Only a system_admin can add a department.
export async function POST(request: Request) {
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

  const result = validateDepartmentInput((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }

  const { data, error } = await auth.supabase
    .from('departments')
    .insert(result.value)
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Department code already exists.' },
        { status: 409 }
      )
    }
    return NextResponse.json({ error: 'Could not add the department.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, department: data })
}
