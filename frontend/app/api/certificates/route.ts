import { NextResponse } from 'next/server'
import { calculateSuggestedPoints, validateCertificateForRule } from '@/lib/activityPoints'
import { requireApiRole } from '@/lib/supabase/server'
import {
  isScheme,
  validateCertificateFile,
  validateCertificateInput,
} from '@/lib/validation'

// POST /api/certificates
// Body: multipart FormData with fields:
//   title, groupNumber (2024) or segment (2019), subActivityCode,
//   achievementType, eventLevel (when needed), file (PDF, max 5 MB)
// The signed-in user can upload a certificate for their own profile.
// The server checks the input, the activity rule, the faculty coordinator
// and calculates the suggested points.
export async function POST(request: Request) {
  const auth = await requireApiRole(['student', 'faculty', 'system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form data.' }, { status: 400 })
  }

  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Please attach a certificate file.' }, { status: 400 })
  }
  const fileError = validateCertificateFile(file)
  if (fileError) {
    return NextResponse.json({ error: fileError }, { status: 400 })
  }

  const { data: profile, error: profileError } = await auth.supabase
    .from('profiles')
    .select('scheme, faculty_coordinator_id')
    .eq('id', auth.user.id)
    .single()

  if (profileError || !profile) {
    return NextResponse.json({ error: 'Your profile is not set up.' }, { status: 403 })
  }
  if (!profile.faculty_coordinator_id) {
    return NextResponse.json(
      { error: 'No faculty coordinator assigned. Go to your profile and set one first.' },
      { status: 400 }
    )
  }

  const scheme = isScheme(profile.scheme) ? profile.scheme : '2024'
  const result = validateCertificateInput(
    {
      title: form.get('title'),
      groupNumber: form.get('groupNumber'),
      segment: form.get('segment'),
      subActivityCode: form.get('subActivityCode'),
      achievementType: form.get('achievementType'),
      eventLevel: form.get('eventLevel'),
    },
    scheme
  )
  if (!result.value) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  const input = result.value

  const { data: rule, error: ruleError } = await auth.supabase
    .from('ktu_rules')
    .select('*')
    .eq('scheme', scheme)
    .eq('sub_activity_code', input.sub_activity_code)
    .maybeSingle()

  if (ruleError) {
    return NextResponse.json({ error: 'Could not check the activity rule.' }, { status: 500 })
  }
  if (!rule) {
    return NextResponse.json(
      { error: 'Sub-activity not found for your scheme.' },
      { status: 400 }
    )
  }
  if (scheme === '2024' && rule.group_number !== input.group_number) {
    return NextResponse.json(
      { error: 'Sub-activity does not belong to the selected group.' },
      { status: 400 }
    )
  }
  if (scheme === '2019' && rule.segment !== input.segment) {
    return NextResponse.json(
      { error: 'Sub-activity does not belong to the selected segment.' },
      { status: 400 }
    )
  }

  const ruleCheck = validateCertificateForRule({
    rule,
    scheme,
    achievementType: input.achievement_type,
    eventLevel: input.event_level,
  })
  if (!ruleCheck.value) {
    return NextResponse.json({ error: ruleCheck.error }, { status: 400 })
  }
  const eventLevel = ruleCheck.value.event_level

  const calc = await calculateSuggestedPoints({
    profileId: auth.user.id,
    scheme,
    subActivityCode: input.sub_activity_code,
    eventLevel,
    achievementType: input.achievement_type,
    client: auth.supabase,
    rule,
  })
  if (calc.error) {
    return NextResponse.json(
      { error: calc.error },
      { status: calc.errorStatus ?? 500 }
    )
  }
  const { suggestedPoints, maxPoints, alreadyEarned } = calc

  const filePath = `certificates/${auth.user.id}/${Date.now()}.pdf`
  const { error: uploadError } = await auth.supabase.storage
    .from('certificates')
    .upload(filePath, await file.arrayBuffer(), {
      contentType: 'application/pdf',
      upsert: false,
    })

  if (uploadError) {
    return NextResponse.json(
      { error: uploadError.message || 'Could not upload the certificate file.' },
      { status: 500 }
    )
  }

  const { error: insertError } = await auth.supabase.from('certificates').insert({
    profile_id: auth.user.id,
    title: input.title,
    scheme,
    group_number: input.group_number,
    segment: input.segment,
    sub_activity_code: input.sub_activity_code,
    sub_activity_name: rule.sub_activity_name,
    event_level: eventLevel,
    achievement_type: input.achievement_type,
    suggested_points: suggestedPoints,
    awarded_points: null,
    status: 'pending',
    file_path: filePath,
    file_deleted: false,
  })

  if (insertError) {
    await auth.supabase.storage.from('certificates').remove([filePath])
    return NextResponse.json({ error: 'Could not save the certificate.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, suggestedPoints, maxPoints, alreadyEarned })
}
