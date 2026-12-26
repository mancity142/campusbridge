import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { validateBatchInput } from '@/lib/validation'

// POST /api/admin/batches
// Body: { name, departmentId, semester, scheme, academicYear, coordinatorId? }
// Only a system_admin can create a batch. The batch also gets a class
// community with the same name.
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

  const result = validateBatchInput((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const input = result.value

  const { data: department, error: departmentError } = await auth.supabase
    .from('departments')
    .select('id')
    .eq('id', input.department_id)
    .maybeSingle()

  if (departmentError) {
    return NextResponse.json({ error: 'Could not check the department.' }, { status: 500 })
  }
  if (!department) {
    return NextResponse.json({ error: 'Department not found.' }, { status: 400 })
  }

  if (input.faculty_coordinator_id) {
    const { data: coordinator, error: coordinatorError } = await auth.supabase
      .from('profiles')
      .select('id, role')
      .eq('id', input.faculty_coordinator_id)
      .maybeSingle()

    if (coordinatorError) {
      return NextResponse.json(
        { error: 'Could not check the faculty coordinator.' },
        { status: 500 }
      )
    }
    if (!coordinator || coordinator.role !== 'faculty') {
      return NextResponse.json(
        { error: 'Faculty coordinator must be a faculty user.' },
        { status: 400 }
      )
    }
  }

  const { data, error } = await auth.supabase
    .from('batches')
    .insert({
      name: input.name,
      department_id: input.department_id,
      semester: input.semester,
      scheme: input.scheme,
      academic_year: input.academic_year,
      faculty_coordinator_id: input.faculty_coordinator_id,
      is_graduated: false,
    })
    .select('*, departments(name, code), faculty_coordinator:faculty_coordinator_id(full_name)')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not create the batch.' }, { status: 500 })
  }

  // Auto-create the class community for this batch.
  const { error: communityError } = await auth.supabase.from('communities').insert({
    name: data.name,
    type: 'class',
    department_id: input.department_id,
    batch_id: data.id,
    created_by: auth.user.id,
    status: 'approved',
    is_active: true,
    banner_index: 6,
  })

  if (communityError) {
    return NextResponse.json({
      ok: true,
      batch: data,
      warning: 'Batch created, but the class community could not be added.',
    })
  }

  return NextResponse.json({ ok: true, batch: data })
}
