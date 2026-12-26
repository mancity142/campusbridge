import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isValidUuid } from '@/lib/validation'

// DELETE /api/admin/departments/[id]
// Only a system_admin can delete a department.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Department id is not valid.' }, { status: 400 })
  }

  const { data, error } = await auth.supabase
    .from('departments')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) {
    return NextResponse.json({ error: 'Could not delete the department.' }, { status: 500 })
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Department not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true })
}
