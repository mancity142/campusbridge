import type { SupabaseClient } from '@supabase/supabase-js'
import type { Scheme } from '@/lib/supabase'
import { supabase } from '@/lib/supabase'
import { calculateSuggestedPoints as calculateWithClient } from '@/lib/pointRules'
import type { PointCalculationResult, RulePointFields } from '@/lib/pointRules'

export {
  getAllowedAchievementTypes,
  validateCertificateForRule,
  GROUP_POINT_CAP_2024,
} from '@/lib/pointRules'
export type {
  RulePointFields,
  RuleCheckResult,
  PointCalculationResult,
} from '@/lib/pointRules'

// Uses the signed-in user's Supabase client unless the caller passes one.
export async function calculateSuggestedPoints(args: {
  profileId: string
  scheme: Scheme
  subActivityCode: string
  eventLevel: string | null
  achievementType: string
  client?: SupabaseClient
  rule?: RulePointFields | null
}): Promise<PointCalculationResult> {
  return calculateWithClient({
    ...args,
    client: args.client ?? supabase,
  })
}
