import type { ActivityLevel, Role, Scheme } from '@/lib/supabase'

// Shared input checks. Used by client forms and by server route handlers.

export const ROLES = ['student', 'faculty', 'system_admin'] as const
export const SCHEMES = ['2019', '2024'] as const
export const COMMUNITY_CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Social', 'Professional'] as const
export const EVENT_CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Social', 'Professional', 'Entrepreneurship', 'Leadership'] as const
export const ACTIVITY_LEVELS = ['college', 'zonal', 'state', 'national', 'international'] as const
export const ACHIEVEMENT_TYPES = [
  'participation',
  'winner_single',
  'winner_group',
  'fixed',
  'tier_1',
  'tier_2',
  'tier_3',
  'first_prize',
  'second_prize',
  'third_prize',
] as const
export const ACHIEVEMENT_TYPES_2019 = [
  'participation',
  'first_prize',
  'second_prize',
  'third_prize',
  'fixed',
  'tier_1',
  'tier_2',
  'tier_3',
] as const
export const ACHIEVEMENT_TYPES_2024 = [
  'participation',
  'winner_single',
  'winner_group',
  'fixed',
  'tier_1',
  'tier_2',
  'tier_3',
] as const
export const SEGMENTS = [
  '1-national',
  '2-sports',
  '3-cultural',
  '4-professional',
  '5-entrepreneurship',
  '6-leadership',
] as const
export const KTU_POINT_FIELDS = [
  'points_l1',
  'points_l2',
  'points_l3',
  'points_l4',
  'points_l5',
  'points_fixed',
  'points_tier_1',
  'points_tier_2',
  'points_tier_3',
] as const

export type AchievementType = typeof ACHIEVEMENT_TYPES[number]
export type KtuPointField = typeof KTU_POINT_FIELDS[number]

const LEVEL_BASED_ACHIEVEMENTS: readonly string[] = [
  'participation',
  'winner_single',
  'winner_group',
  'first_prize',
  'second_prize',
  'third_prize',
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const GITHUB_RE = /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]{1,39}\/?$/
const LINKEDIN_RE = /^[A-Za-z0-9-]{3,100}$/
const PHONE_RE = /^\+?[0-9][0-9 -]{6,15}$/
const ROLL_RE = /^[A-Za-z0-9/-]{2,30}$/
const DEPARTMENT_CODE_RE = /^[A-Z0-9]{2,10}$/
const ACADEMIC_YEAR_RE = /^\d{4}(-\d{2,4})?$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/

// Trim, collapse spaces and cut to the max length.
export function cleanText(value: unknown, maxLength = 100): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && EMAIL_RE.test(value)
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

export function isRole(value: unknown): value is Role {
  return isOneOf(ROLES, value)
}

export function isScheme(value: unknown): value is Scheme {
  return isOneOf(SCHEMES, value)
}

export function isCommunityCategory(value: unknown): boolean {
  return isOneOf(COMMUNITY_CATEGORIES, value)
}

export function isEventCategory(value: unknown): boolean {
  return isOneOf(EVENT_CATEGORIES, value)
}

export function isActivityLevel(value: unknown): value is ActivityLevel {
  return isOneOf(ACTIVITY_LEVELS, value)
}

export function isAchievementType(value: unknown): value is AchievementType {
  return isOneOf(ACHIEVEMENT_TYPES, value)
}

export function isAchievementTypeForScheme(
  scheme: Scheme,
  value: unknown
): value is AchievementType {
  return scheme === '2024'
    ? isOneOf(ACHIEVEMENT_TYPES_2024, value)
    : isOneOf(ACHIEVEMENT_TYPES_2019, value)
}

export function isSegment(value: unknown): boolean {
  return isOneOf(SEGMENTS, value)
}

export function isLevelBasedAchievement(value: string): boolean {
  return LEVEL_BASED_ACHIEVEMENTS.includes(value)
}

export function isGithubUrl(value: string): boolean {
  return GITHUB_RE.test(value)
}

export function isLinkedinUsername(value: string): boolean {
  return LINKEDIN_RE.test(value)
}

export function isPhoneNumber(value: string): boolean {
  return PHONE_RE.test(value)
}

export function isValidDateValue(value: string): boolean {
  return value.length <= 40 && DATE_RE.test(value) && !Number.isNaN(Date.parse(value))
}

// Simple CSV parser. Handles quoted fields, commas inside quotes, escaped
// quotes and both LF and CRLF line ends. Blank lines are skipped.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  const input = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter(cells => cells.some(cell => cell.trim() !== ''))
}

export interface UserImportRow {
  full_name: string
  email: string
  roll_number: string | null
  department_code: string | null
  semester: number | null
  academic_year: string | null
  scheme: Scheme | null
  role: Role
}

// Validates one CSV data row. `headers` are the lowercase column names.
export function validateUserImportRow(
  cells: string[],
  headers: string[]
): { row?: UserImportRow; error?: string } {
  const rec: Record<string, string> = {}
  headers.forEach((h, i) => {
    rec[h] = cleanText(cells[i] ?? '', 200)
  })

  const email = (rec.email || '').toLowerCase()
  if (!email) return { error: 'email is required' }
  if (!isValidEmail(email)) return { error: `${email}: invalid email address` }

  const full_name = cleanText(rec.full_name, 100)
  if (!full_name) return { error: `${email}: full_name is required` }

  const roleRaw = (rec.role || 'student').toLowerCase()
  if (!isRole(roleRaw)) {
    return { error: `${email}: role must be student, faculty or system_admin` }
  }

  let semester: number | null = null
  if (rec.semester) {
    const n = Number(rec.semester)
    if (!Number.isInteger(n) || n < 1 || n > 8) {
      return { error: `${email}: semester must be a whole number from 1 to 8` }
    }
    semester = n
  }

  let scheme: Scheme | null = null
  if (rec.scheme) {
    if (!isScheme(rec.scheme)) {
      return { error: `${email}: scheme must be 2019 or 2024` }
    }
    scheme = rec.scheme
  }

  const roll_number = cleanText(rec.roll_number, 30)
  if (roll_number && !ROLL_RE.test(roll_number)) {
    return { error: `${email}: roll_number has invalid characters` }
  }

  const department_code = cleanText(rec.department_code, 10).toUpperCase()
  const academic_year = cleanText(rec.academic_year, 20)

  return {
    row: {
      full_name,
      email,
      roll_number: roll_number || null,
      department_code: department_code || null,
      semester,
      academic_year: academic_year || null,
      scheme,
      role: roleRaw,
    },
  }
}

// ---------------------------------------------------------------------------
// Community create
// ---------------------------------------------------------------------------

export interface CommunityInput {
  name: string
  description: string | null
  category: string
}

export function validateCommunityInput(
  input: Record<string, unknown>
): { value?: CommunityInput; error?: string } {
  const name = cleanText(input.name, 100)
  if (!name) return { error: 'Community name is required.' }

  const category = cleanText(input.category, 40)
  if (!isCommunityCategory(category)) {
    return { error: 'Category must be Technical, Cultural, Sports, Social or Professional.' }
  }

  const description = cleanText(input.description, 1000)
  return {
    value: {
      name,
      description: description || null,
      category,
    },
  }
}

// ---------------------------------------------------------------------------
// Event create
// ---------------------------------------------------------------------------

export interface EventInput {
  title: string
  description: string | null
  event_date: string
  registration_deadline: string | null
  venue: string | null
  ktu_category: string | null
  activity_level: ActivityLevel | null
  suggested_points: number
  max_participants: number | null
}

export function validateEventInput(
  input: Record<string, unknown>
): { value?: EventInput; error?: string } {
  const title = cleanText(input.title, 150)
  if (!title) return { error: 'Title is required.' }

  const event_date = cleanText(input.eventDate, 40)
  if (!event_date) return { error: 'Event date is required.' }
  if (!isValidDateValue(event_date)) return { error: 'Event date is not valid.' }

  const deadlineRaw = cleanText(input.registrationDeadline, 40)
  if (deadlineRaw && !isValidDateValue(deadlineRaw)) {
    return { error: 'Registration deadline is not valid.' }
  }

  const venue = cleanText(input.venue, 150)
  const description = cleanText(input.description, 2000)

  const ktuCategory = cleanText(input.ktuCategory, 40)
  if (ktuCategory && !isEventCategory(ktuCategory)) {
    return { error: 'Event category is not valid.' }
  }

  const levelRaw = cleanText(input.activityLevel, 20)
  if (levelRaw && !isActivityLevel(levelRaw)) {
    return { error: 'Event level must be college, zonal, state, national or international.' }
  }

  let suggested_points = 0
  const pointsRaw = input.suggestedPoints
  if (pointsRaw !== null && pointsRaw !== undefined && pointsRaw !== '') {
    const n = typeof pointsRaw === 'number' ? pointsRaw : Number(String(pointsRaw).trim())
    if (!Number.isInteger(n) || n < 0 || n > 1000) {
      return { error: 'Suggested points must be a whole number from 0 to 1000.' }
    }
    suggested_points = n
  }

  let max_participants: number | null = null
  const maxRaw = input.maxParticipants
  if (maxRaw !== null && maxRaw !== undefined && maxRaw !== '') {
    const n = typeof maxRaw === 'number' ? maxRaw : Number(String(maxRaw).trim())
    if (!Number.isInteger(n) || n < 1 || n > 100000) {
      return { error: 'Max participants must be a whole number from 1 to 100000.' }
    }
    max_participants = n
  }

  return {
    value: {
      title,
      description: description || null,
      event_date,
      registration_deadline: deadlineRaw || null,
      venue: venue || null,
      ktu_category: ktuCategory || null,
      activity_level: levelRaw ? (levelRaw as ActivityLevel) : null,
      suggested_points,
      max_participants,
    },
  }
}

// ---------------------------------------------------------------------------
// Certificate upload
// ---------------------------------------------------------------------------

export interface CertificateInput {
  title: string
  group_number: number | null
  segment: string | null
  sub_activity_code: string
  achievement_type: AchievementType
  event_level: ActivityLevel | null
}

export function validateCertificateInput(
  input: Record<string, unknown>,
  scheme: Scheme
): { value?: CertificateInput; error?: string } {
  const title = cleanText(input.title, 150)
  if (!title) return { error: 'Please enter a title.' }

  const sub_activity_code = cleanText(input.subActivityCode, 30)
  if (!sub_activity_code) return { error: 'Please select a sub-activity.' }

  const achievementRaw = cleanText(input.achievementType, 40).toLowerCase()
  if (!achievementRaw) return { error: 'Please select an achievement type.' }
  if (!isAchievementType(achievementRaw)) {
    return { error: 'Achievement type is not valid.' }
  }
  if (!isAchievementTypeForScheme(scheme, achievementRaw)) {
    return { error: 'Achievement type is not valid for your scheme.' }
  }
  const achievement_type = achievementRaw

  const levelRaw = cleanText(input.eventLevel, 20).toLowerCase()
  if (levelRaw && !isActivityLevel(levelRaw)) {
    return { error: 'Event level must be college, zonal, state, national or international.' }
  }
  if (isLevelBasedAchievement(achievement_type) && !levelRaw) {
    return { error: 'Please select an event level for this achievement type.' }
  }
  // Fixed and tier types do not use an event level.
  const event_level = isLevelBasedAchievement(achievement_type)
    ? (levelRaw as ActivityLevel)
    : null

  let group_number: number | null = null
  let segment: string | null = null

  if (scheme === '2024') {
    const raw = input.groupNumber
    const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim())
    if (!Number.isInteger(n) || n < 1 || n > 3) {
      return { error: 'Please select an activity group.' }
    }
    group_number = n
  } else {
    const seg = cleanText(input.segment, 30)
    if (!isSegment(seg)) {
      return { error: 'Please select an activity segment.' }
    }
    segment = seg
  }

  return {
    value: {
      title,
      group_number,
      segment,
      sub_activity_code,
      achievement_type,
      event_level,
    },
  }
}

export const CERT_MAX_FILE_BYTES = 5 * 1024 * 1024

// The storage bucket accepts PDF files only, 5 MB max.
export function validateCertificateFile(file: File): string | null {
  const name = file.name.toLowerCase()
  if (!name.endsWith('.pdf')) return 'Certificate file must be a PDF.'
  if (file.size <= 0) return 'Certificate file is empty.'
  if (file.size > CERT_MAX_FILE_BYTES) return 'Certificate file is too large. Max 5 MB.'
  if (file.type && file.type !== 'application/pdf') {
    return 'Certificate file must be a PDF.'
  }
  return null
}

// ---------------------------------------------------------------------------
// Admin: departments
// ---------------------------------------------------------------------------

export interface DepartmentInput {
  name: string
  code: string
}

export function validateDepartmentInput(
  input: Record<string, unknown>
): { value?: DepartmentInput; error?: string } {
  const name = cleanText(input.name, 100)
  if (!name) return { error: 'Department name is required.' }

  const code = cleanText(input.code, 10).toUpperCase()
  if (!code) return { error: 'Department code is required.' }
  if (!DEPARTMENT_CODE_RE.test(code)) {
    return { error: 'Department code must be 2 to 10 letters or numbers.' }
  }

  return { value: { name, code } }
}

// ---------------------------------------------------------------------------
// Admin: batches
// ---------------------------------------------------------------------------

export interface BatchInput {
  name: string
  department_id: string
  semester: number
  scheme: Scheme
  academic_year: string
  faculty_coordinator_id: string | null
}

export function validateBatchInput(
  input: Record<string, unknown>
): { value?: BatchInput; error?: string } {
  const name = cleanText(input.name, 100)
  if (!name) return { error: 'Batch name is required.' }

  if (!isValidUuid(input.departmentId)) {
    return { error: 'Select a valid department.' }
  }

  const rawSemester = input.semester
  const semester = typeof rawSemester === 'number'
    ? rawSemester
    : Number(String(rawSemester ?? '').trim())
  if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
    return { error: 'Semester must be a whole number from 1 to 8.' }
  }

  if (!isScheme(input.scheme)) {
    return { error: 'Scheme must be 2019 or 2024.' }
  }

  const academic_year = cleanText(input.academicYear, 20)
  if (!academic_year) return { error: 'Academic year is required.' }
  if (!ACADEMIC_YEAR_RE.test(academic_year)) {
    return { error: 'Academic year must look like 2025-29.' }
  }

  let faculty_coordinator_id: string | null = null
  const coordinatorRaw = input.coordinatorId
  if (coordinatorRaw !== null && coordinatorRaw !== undefined && coordinatorRaw !== '') {
    if (!isValidUuid(coordinatorRaw)) {
      return { error: 'Faculty coordinator is not valid.' }
    }
    faculty_coordinator_id = coordinatorRaw
  }

  return {
    value: {
      name,
      department_id: input.departmentId,
      semester,
      scheme: input.scheme,
      academic_year,
      faculty_coordinator_id,
    },
  }
}

// ---------------------------------------------------------------------------
// Admin: KTU rules
// ---------------------------------------------------------------------------

export function validateKtuRuleUpdate(
  input: Record<string, unknown>
): { value?: { field: KtuPointField; value: number }; error?: string } {
  const field = input.field
  if (!isOneOf(KTU_POINT_FIELDS, field)) {
    return { error: 'That field cannot be edited.' }
  }

  const raw = input.value
  const value = typeof raw === 'number'
    ? raw
    : typeof raw === 'string' && raw.trim() !== ''
      ? Number(raw.trim())
      : NaN
  if (!Number.isInteger(value) || value < 0 || value > 1000) {
    return { error: 'Points must be a whole number from 0 to 1000.' }
  }

  return { value: { field, value } }
}

// ---------------------------------------------------------------------------
// Admin: community approval
// ---------------------------------------------------------------------------

export function validateCommunityDecision(
  input: Record<string, unknown>
): { value?: { action: 'approve' | 'reject' }; error?: string } {
  if (!isOneOf(REVIEW_ACTIONS, input.action)) {
    return { error: 'Action must be approve or reject.' }
  }
  return { value: { action: input.action } }
}

// ---------------------------------------------------------------------------
// Faculty: certificate review
// ---------------------------------------------------------------------------

export interface CertificateReviewInput {
  action: 'approve' | 'reject'
  remarks: string | null
}

export function validateCertificateReviewInput(
  input: Record<string, unknown>
): { value?: CertificateReviewInput; error?: string } {
  if (!isOneOf(REVIEW_ACTIONS, input.action)) {
    return { error: 'Action must be approve or reject.' }
  }
  const action = input.action

  const remarksRaw = typeof input.remarks === 'string' ? input.remarks.trim() : ''
  if (remarksRaw.length > 1000) {
    return { error: 'Remarks must be 1000 characters or less.' }
  }
  if (action === 'reject' && !remarksRaw) {
    return { error: 'Please enter a reason for rejection.' }
  }

  return { value: { action, remarks: remarksRaw || null } }
}

// ---------------------------------------------------------------------------
// Community manage: announcements and members
// ---------------------------------------------------------------------------

export interface AnnouncementInput {
  title: string
  content: string
  expires_at: string | null
}

export function validateAnnouncementInput(
  input: Record<string, unknown>
): { value?: AnnouncementInput; error?: string } {
  const title = cleanText(input.title, 150)
  if (!title) return { error: 'Announcement title is required.' }

  const contentRaw = typeof input.content === 'string' ? input.content.trim() : ''
  if (!contentRaw) return { error: 'Announcement content is required.' }
  if (contentRaw.length > 5000) {
    return { error: 'Announcement content must be 5000 characters or less.' }
  }

  const expiryRaw = cleanText(input.expiresAt, 40)
  if (expiryRaw && !isValidDateValue(expiryRaw)) {
    return { error: 'Expiry date is not valid.' }
  }

  return {
    value: {
      title,
      content: contentRaw,
      expires_at: expiryRaw || null,
    },
  }
}

export const COMMUNITY_MEMBER_ROLES = ['admin', 'member'] as const
const REVIEW_ACTIONS = ['approve', 'reject'] as const
const REGISTRATION_ACTIONS = ['register', 'unregister'] as const

export function isCommunityMemberRole(value: unknown): value is 'admin' | 'member' {
  return isOneOf(COMMUNITY_MEMBER_ROLES, value)
}

// ---------------------------------------------------------------------------
// Event registration
// ---------------------------------------------------------------------------

export function validateEventRegistrationInput(
  input: Record<string, unknown>
): { value?: { action: 'register' | 'unregister' }; error?: string } {
  if (!isOneOf(REGISTRATION_ACTIONS, input.action)) {
    return { error: 'Action must be register or unregister.' }
  }
  return { value: { action: input.action } }
}
