import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isValidUuid, validateKtuRuleUpdate } from '@/lib/validation'

// PATCH /api/admin/ktu-rules/[id]
// Body: { field: 'points_l1' | ... | 'points_tier_3', value: number }
// Only a system_admin can change a KTU rule point value.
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
    return NextResponse.json({ error: 'Rule id is not valid.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const result = validateKtuRuleUpdate((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }

  const { data, error } = await auth.supabase
    .from('ktu_rules')
    .update({ [result.value.field]: result.value.value })
    .eq('id', id)
    .select('id')

  if (error) {
    return NextResponse.json({ error: 'Could not update the rule.' }, { status: 500 })
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Rule not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true })
}
