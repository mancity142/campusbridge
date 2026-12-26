import type { SupabaseClient } from '@supabase/supabase-js'
import { KTU_TARGET_PER_GROUP_2024, supabase } from '@/lib/supabase'
import type { ActivityLevel, Scheme } from '@/lib/supabase'
import {
  ACTIVITY_LEVELS,
  isAchievementType,
  isAchievementTypeForScheme,
  isActivityLevel,
  isLevelBasedAchievement,
} from '@/lib/validation'
import type { AchievementType } from '@/lib/validation'

// The point fields on a `ktu_rules` row. Values can be null in old rows.
export interface RulePointFields {
  scheme?: string | null
  group_number?: number | null
  segment?: string | null
  sub_activity_code?: string | null
  sub_activity_name?: string | null
  points_l1: number | null
  points_l2: number | null
  points_l3: number | null
  points_l4: number | null
  points_l5: number | null
  points_fixed: number | null
  points_tier_1: number | null
  points_tier_2: number | null
  points_tier_3: number | null
  has_participation: boolean | null
  has_winner_single: boolean | null
  has_winner_group: boolean | null
  winner_first_add: number | null
  winner_second_add: number | null
  winner_third_add: number | null
  max_points: number | null
}

const LEVEL_POINT_FIELDS: Record<
  ActivityLevel,
  'points_l1' | 'points_l2' | 'points_l3' | 'points_l4' | 'points_l5'
> = {
  college: 'points_l1',
  zonal: 'points_l2',
  state: 'points_l3',
  national: 'points_l4',
  international: 'points_l5',
}

function hasLevelPoints(rule: RulePointFields): boolean {
  return (
    (rule.points_l1 ?? 0) > 0 ||
    (rule.points_l2 ?? 0) > 0 ||
    (rule.points_l3 ?? 0) > 0 ||
    (rule.points_l4 ?? 0) > 0 ||
    (rule.points_l5 ?? 0) > 0
  )
}

// Lists the achievement types a rule row supports for the given scheme.
// Only types with a point value above 0 are listed.
export function getAllowedAchievementTypes(
  rule: RulePointFields,
  scheme: Scheme
): AchievementType[] {
  const allowed: AchievementType[] = []
  const levelPoints = hasLevelPoints(rule)

  if (scheme === '2019') {
    if (rule.has_participation !== false && levelPoints) allowed.push('participation')
    if (levelPoints && (rule.winner_first_add ?? 0) > 0) allowed.push('first_prize')
    if (levelPoints && (rule.winner_second_add ?? 0) > 0) allowed.push('second_prize')
    if (levelPoints && (rule.winner_third_add ?? 0) > 0) allowed.push('third_prize')
  } else {
    if (rule.has_participation !== false && levelPoints) allowed.push('participation')
    if (rule.has_winner_single && levelPoints) allowed.push('winner_single')
    if (rule.has_winner_group && levelPoints) allowed.push('winner_group')
  }

  if ((rule.points_fixed ?? 0) > 0) allowed.push('fixed')
  if ((rule.points_tier_1 ?? 0) > 0) allowed.push('tier_1')
  if ((rule.points_tier_2 ?? 0) > 0) allowed.push('tier_2')
  if ((rule.points_tier_3 ?? 0) > 0) allowed.push('tier_3')

  return allowed
}

export interface RuleCheckResult {
  value?: { event_level: ActivityLevel | null }
  error?: string
}

// Checks the achievement type and event level against the rule and scheme.
// Fixed and tier types have no event level, so it is cleared to null.
export function validateCertificateForRule({
  rule,
  scheme,
  achievementType,
  eventLevel,
}: {
  rule: RulePointFields
  scheme: Scheme
  achievementType: string
  eventLevel: string | null
}): RuleCheckResult {
  if (!isAchievementType(achievementType) || !isAchievementTypeForScheme(scheme, achievementType)) {
    return { error: 'Achievement type is not valid for your scheme.' }
  }

  if (!getAllowedAchievementTypes(rule, scheme).includes(achievementType)) {
    return { error: 'This achievement type is not allowed for the selected activity.' }
  }

  if (!isLevelBasedAchievement(achievementType)) {
    return { value: { event_level: null } }
  }

  if (!eventLevel || !isActivityLevel(eventLevel)) {
    return { error: 'Please select an event level for this achievement type.' }
  }

  return { value: { event_level: eventLevel } }
}

export interface PointCalculationResult {
  suggestedPoints: number
  maxPoints: number
  alreadyEarned: number
  eventLevel: ActivityLevel | null
  message?: string
  error?: string
  errorStatus?: 400 | 500
}

export async function calculateSuggestedPoints({
  profileId,
  scheme,
  subActivityCode,
  eventLevel,
  achievementType,
  client = supabase,
  rule: ruleInput,
}: {
  profileId: string
  scheme: Scheme
  subActivityCode: string
  eventLevel: string | null
  achievementType: string
  client?: SupabaseClient
  rule?: RulePointFields | null
}): Promise<PointCalculationResult> {
  let rule = ruleInput ?? null

  if (!rule) {
    const { data, error } = await client
      .from('ktu_rules')
      .select('*')
      .eq('scheme', scheme)
      .eq('sub_activity_code', subActivityCode)
      .maybeSingle()

    if (error) {
      return {
        suggestedPoints: 0,
        maxPoints: 0,
        alreadyEarned: 0,
        eventLevel: null,
        error: 'Could not load the activity rule.',
        errorStatus: 500,
      }
    }
    if (!data) {
      return {
        suggestedPoints: 0,
        maxPoints: 0,
        alreadyEarned: 0,
        eventLevel: null,
        message: 'Activity rule not found in database.',
      }
    }
    rule = data as RulePointFields
  }

  const ruleCheck = validateCertificateForRule({
    rule,
    scheme,
    achievementType,
    eventLevel,
  })
  if (!ruleCheck.value) {
    return {
      suggestedPoints: 0,
      maxPoints: rule.max_points ?? 0,
      alreadyEarned: 0,
      eventLevel: null,
      message: ruleCheck.error,
      error: ruleCheck.error,
      errorStatus: 400,
    }
  }
  const normalizedLevel = ruleCheck.value.event_level

  const { data: existingRecords, error: existingError } = await client
    .from('activity_point_records')
    .select('awarded_points, event_level, sub_activity_code, group_number')
    .eq('profile_id', profileId)
    .eq('scheme', scheme)

  if (existingError) {
    return {
      suggestedPoints: 0,
      maxPoints: rule.max_points ?? 0,
      alreadyEarned: 0,
      eventLevel: normalizedLevel,
      error: 'Could not check your existing points.',
      errorStatus: 500,
    }
  }

  const records = existingRecords ?? []
  const codeRecords = records.filter(r => r.sub_activity_code === subActivityCode)
  const alreadyEarned = codeRecords.reduce(
    (sum: number, r: any) => sum + (r.awarded_points ?? 0),
    0
  )
  const maxPoints = rule.max_points ?? 0

  // 2024 rule: a higher-level record for the same activity blocks a lower level.
  if (scheme === '2024' && normalizedLevel) {
    const currentIndex = ACTIVITY_LEVELS.indexOf(normalizedLevel)
    for (const record of codeRecords) {
      if (record.event_level && isActivityLevel(record.event_level)) {
        const existingIndex = ACTIVITY_LEVELS.indexOf(record.event_level)
        if (existingIndex > currentIndex) {
          return {
            suggestedPoints: 0,
            maxPoints,
            alreadyEarned,
            eventLevel: normalizedLevel,
            message: 'A higher-level record already exists for this activity (KTU 2024 Rule).',
          }
        }
      }
    }
  }

  let rawPoints = 0
  if (achievementType === 'fixed') {
    rawPoints = rule.points_fixed ?? 0
  } else if (achievementType === 'tier_1') {
    rawPoints = rule.points_tier_1 ?? 0
  } else if (achievementType === 'tier_2') {
    rawPoints = rule.points_tier_2 ?? 0
  } else if (achievementType === 'tier_3') {
    rawPoints = rule.points_tier_3 ?? 0
  } else if (normalizedLevel) {
    const levelPoints = rule[LEVEL_POINT_FIELDS[normalizedLevel]] ?? 0
    if (
      achievementType === 'participation' ||
      achievementType === 'winner_single' ||
      achievementType === 'winner_group'
    ) {
      rawPoints = levelPoints
    } else if (achievementType === 'first_prize') {
      rawPoints = levelPoints + (rule.winner_first_add ?? 0)
    } else if (achievementType === 'second_prize') {
      rawPoints = levelPoints + (rule.winner_second_add ?? 0)
    } else if (achievementType === 'third_prize') {
      rawPoints = levelPoints + (rule.winner_third_add ?? 0)
    }
  }

  // Room left for this sub-activity.
  let remaining = Math.max(0, maxPoints - alreadyEarned)
  let cappedByGroup = false

  // 2024 scheme: 40 point cap for each activity group.
  if (scheme === '2024' && rule.group_number !== null && rule.group_number !== undefined) {
    const groupEarned = records
      .filter(r => r.group_number === rule.group_number)
      .reduce((sum: number, r: any) => sum + (r.awarded_points ?? 0), 0)
    const groupRemaining = Math.max(0, KTU_TARGET_PER_GROUP_2024 - groupEarned)
    if (groupRemaining < remaining) {
      remaining = groupRemaining
      cappedByGroup = true
    }
  }

  const suggestedPoints = Math.max(0, Math.min(rawPoints, remaining))

  let message: string | undefined
  if (rawPoints === 0) {
    message = 'No points configured for this combination. Check activity rules.'
  } else if (suggestedPoints === 0) {
    message = cappedByGroup
      ? `Maximum ${KTU_TARGET_PER_GROUP_2024} points for this group already reached.`
      : 'Max points already reached for this activity category.'
  } else if (suggestedPoints < rawPoints) {
    message = cappedByGroup
      ? `Points capped. You earn ${suggestedPoints} (would be ${rawPoints}) due to the ${KTU_TARGET_PER_GROUP_2024}pt group limit.`
      : `Points capped. You earn ${suggestedPoints} (would be ${rawPoints}) due to the ${maxPoints}pt maximum limit.`
  }

  return {
    suggestedPoints,
    maxPoints,
    alreadyEarned,
    eventLevel: normalizedLevel,
    message,
  }
}
