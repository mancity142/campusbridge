import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isValidUuid } from '@/lib/validation'

// PATCH /api/admin/batches/[id]
// Body: { action: 'advance' | 'graduate' }
// Only a system_admin can move a batch to the next semester or mark it as
// graduated. Advance also updates the students and the class community.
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
    return NextResponse.json({ error: 'Batch id is not valid.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const action = (body as { action?: unknown } | null)?.action
  if (action !== 'advance' && action !== 'graduate') {
    return NextResponse.json(
      { error: 'Action must be advance or graduate.' },
      { status: 400 }
    )
  }

  const { data: batch, error: batchError } = await auth.supabase
    .from('batches')
    .select('id, name, semester, is_graduated')
    .eq('id', id)
    .maybeSingle()

  if (batchError) {
    return NextResponse.json({ error: 'Could not check the batch.' }, { status: 500 })
  }
  if (!batch) {
    return NextResponse.json({ error: 'Batch not found.' }, { status: 404 })
  }
  if (batch.is_graduated) {
    return NextResponse.json({ error: 'This batch is already graduated.' }, { status: 400 })
  }

  if (action === 'graduate') {
    if (batch.semester < 8) {
      return NextResponse.json(
        { error: 'Only a batch in S8 can be marked as graduated.' },
        { status: 400 }
      )
    }

    const { error } = await auth.supabase
      .from('batches')
      .update({ is_graduated: true })
      .eq('id', id)

    if (error) {
      return NextResponse.json({ error: 'Could not update the batch.' }, { status: 500 })
    }

    return NextResponse.json({ ok: true, batch: { ...batch, is_graduated: true } })
  }

  if (batch.semester >= 8) {
    return NextResponse.json(
      { error: 'This batch is in S8. Mark it as graduated instead.' },
      { status: 400 }
    )
  }

  const newSemester = batch.semester + 1
  const newName = batch.name.replace(`S${batch.semester}`, `S${newSemester}`)

  const { error: batchUpdateError } = await auth.supabase
    .from('batches')
    .update({ semester: newSemester, name: newName })
    .eq('id', id)

  if (batchUpdateError) {
    return NextResponse.json({ error: 'Could not update the batch.' }, { status: 500 })
  }

  const { error: profileUpdateError } = await auth.supabase
    .from('profiles')
    .update({ semester: newSemester })
    .eq('batch_id', id)

  if (profileUpdateError) {
    return NextResponse.json(
      { error: 'Batch semester updated, but the students could not be updated.' },
      { status: 500 }
    )
  }

  const { error: communityUpdateError } = await auth.supabase
    .from('communities')
    .update({ name: newName })
    .eq('batch_id', id)
    .eq('type', 'class')

  if (communityUpdateError) {
    return NextResponse.json(
      { error: 'Batch semester updated, but the class community could not be renamed.' },
      { status: 500 }
    )
  }

  return NextResponse.json({
    ok: true,
    batch: { ...batch, semester: newSemester, name: newName },
  })
}
