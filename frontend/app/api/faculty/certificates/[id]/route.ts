import { NextResponse } from 'next/server'
import { calculateSuggestedPoints } from '@/lib/activityPoints'
import { requireApiRole } from '@/lib/supabase/server'
import {
  isScheme,
  isValidUuid,
  validateCertificateReviewInput,
} from '@/lib/validation'

// POST /api/faculty/certificates/[id]
// Body: { action: 'approve' | 'reject', remarks?: string }
// Only the student's faculty coordinator or a system_admin can review a
// pending certificate. Approve recalculates the points on the server, saves
// the points record and updates the certificate. Reject needs remarks.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Certificate id is not valid.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const result = validateCertificateReviewInput((body ?? {}) as Record<string, unknown>)
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const { action, remarks } = result.value

  const { data: cert, error: certError } = await auth.supabase
    .from('certificates')
    .select(
      'id, profile_id, title, group_number, segment, sub_activity_code, event_level, achievement_type, status'
    )
    .eq('id', id)
    .maybeSingle()

  if (certError) {
    return NextResponse.json({ error: 'Could not check the certificate.' }, { status: 500 })
  }
  if (!cert) {
    return NextResponse.json({ error: 'Certificate not found.' }, { status: 404 })
  }
  if (cert.status !== 'pending') {
    return NextResponse.json(
      { error: 'This certificate is already reviewed.' },
      { status: 400 }
    )
  }

  const { data: student, error: studentError } = await auth.supabase
    .from('profiles')
    .select('scheme, faculty_coordinator_id')
    .eq('id', cert.profile_id)
    .maybeSingle()

  if (studentError) {
    return NextResponse.json({ error: 'Could not check the student profile.' }, { status: 500 })
  }
  if (!student) {
    return NextResponse.json({ error: 'Student profile not found.' }, { status: 400 })
  }

  if (
    auth.profile.role !== 'system_admin' &&
    student.faculty_coordinator_id !== auth.user.id
  ) {
    return NextResponse.json(
      { error: 'Only the student\'s faculty coordinator can review this certificate.' },
      { status: 403 }
    )
  }

  const now = new Date().toISOString()

  if (action === 'reject') {
    const { data: updated, error: updateError } = await auth.supabase
      .from('certificates')
      .update({
        status: 'rejected',
        awarded_points: null,
        reviewed_by: auth.user.id,
        reviewed_at: now,
        faculty_remarks: remarks,
      })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id')

    if (updateError || !updated || updated.length === 0) {
      return NextResponse.json({ error: 'Could not update the certificate.' }, { status: 500 })
    }

    await auth.supabase.from('notifications').insert({
      profile_id: cert.profile_id,
      type: 'certificate_rejected',
      title: 'Certificate Rejected',
      body: `Your certificate "${cert.title}" was rejected. Reason: ${remarks}`,
      related_id: cert.id,
    })

    return NextResponse.json({ ok: true, status: 'rejected' })
  }

  const studentScheme = isScheme(student.scheme) ? student.scheme : '2024'

  const calc = await calculateSuggestedPoints({
    profileId: cert.profile_id,
    scheme: studentScheme,
    subActivityCode: cert.sub_activity_code ?? 'unknown',
    eventLevel: cert.event_level ?? null,
    achievementType: cert.achievement_type ?? 'fixed',
    client: auth.supabase,
  })
  if (calc.error) {
    return NextResponse.json(
      { error: calc.error },
      { status: calc.errorStatus ?? 500 }
    )
  }
  const suggestedPoints = calc.suggestedPoints
  const eventLevel = calc.eventLevel ?? null

  const { error: recordError } = await auth.supabase
    .from('activity_point_records')
    .insert({
      profile_id: cert.profile_id,
      certificate_id: cert.id,
      scheme: studentScheme,
      group_number: cert.group_number ?? null,
      segment: cert.segment ?? null,
      sub_activity_code: cert.sub_activity_code ?? null,
      event_level: eventLevel,
      achievement_type: cert.achievement_type ?? null,
      awarded_points: suggestedPoints,
      approved_by: auth.user.id,
    })

  if (recordError) {
    return NextResponse.json(
      { error: 'Could not save the points record.' },
      { status: 500 }
    )
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from('certificates')
    .update({
      status: 'approved',
      awarded_points: suggestedPoints,
      event_level: eventLevel,
      reviewed_by: auth.user.id,
      reviewed_at: now,
      faculty_remarks: remarks,
    })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')

  if (updateError || !updated || updated.length === 0) {
    // Remove the points record so the data stays consistent.
    await auth.supabase
      .from('activity_point_records')
      .delete()
      .eq('certificate_id', cert.id)
    return NextResponse.json({ error: 'Could not update the certificate.' }, { status: 500 })
  }

  await auth.supabase.from('notifications').insert({
    profile_id: cert.profile_id,
    type: 'certificate_approved',
    title: 'Certificate Approved',
    body: `Your certificate "${cert.title}" was approved. You earned ${suggestedPoints} activity points.`,
    related_id: cert.id,
  })

  return NextResponse.json({ ok: true, status: 'approved', awardedPoints: suggestedPoints })
}
