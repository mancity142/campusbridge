import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  calculateSuggestedPoints,
  getAllowedAchievementTypes,
  validateCertificateForRule,
  type RulePointFields,
} from './pointRules'
import { validateCertificateInput } from './validation'

type QueryResult = { data: unknown; error: { message: string } | null }

function makeRule(overrides: Partial<RulePointFields> = {}): RulePointFields {
  return {
    group_number: 1,
    segment: null,
    sub_activity_code: '1.1',
    points_l1: 1,
    points_l2: 5,
    points_l3: 10,
    points_l4: 20,
    points_l5: 40,
    points_fixed: 0,
    points_tier_1: 0,
    points_tier_2: 0,
    points_tier_3: 0,
    has_participation: true,
    has_winner_single: false,
    has_winner_group: false,
    winner_first_add: 0,
    winner_second_add: 0,
    winner_third_add: 0,
    max_points: 40,
    ...overrides,
  }
}

// Fake Supabase client. It returns fixed results for rules and records.
function makeClient({
  ruleResult = { data: null, error: null },
  recordsResult = { data: [], error: null },
}: {
  ruleResult?: QueryResult
  recordsResult?: QueryResult
} = {}): SupabaseClient {
  return {
    from(table: string) {
      const result = table === 'ktu_rules' ? ruleResult : recordsResult
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => result,
        then: (
          resolve: (value: QueryResult) => unknown,
          reject: (reason: unknown) => unknown
        ) => Promise.resolve(result).then(resolve, reject),
      }
      return builder
    },
  } as unknown as SupabaseClient
}

function makeRecord(
  awarded_points: number,
  sub_activity_code = '1.1',
  group_number: number | null = 1,
  event_level: string | null = null
) {
  return { awarded_points, sub_activity_code, group_number, event_level }
}

describe('getAllowedAchievementTypes', () => {
  it('allows only winner_single on a 2024 winners-only rule', () => {
    const rule = makeRule({
      has_participation: false,
      has_winner_single: true,
    })
    expect(getAllowedAchievementTypes(rule, '2024')).toEqual(['winner_single'])
  })

  it('allows only fixed on a fixed-only rule', () => {
    const rule = makeRule({
      points_l1: 0,
      points_l2: 0,
      points_l3: 0,
      points_l4: 0,
      points_l5: 0,
      points_fixed: 5,
      max_points: 5,
    })
    expect(getAllowedAchievementTypes(rule, '2024')).toEqual(['fixed'])
  })

  it('hides a tier whose point value is 0', () => {
    const rule = makeRule({
      points_l1: 0,
      points_l2: 0,
      points_l3: 0,
      points_l4: 0,
      points_l5: 0,
      points_tier_1: 25,
      points_tier_2: 15,
      points_tier_3: 0,
    })
    expect(getAllowedAchievementTypes(rule, '2024')).toEqual(['tier_1', 'tier_2'])
  })

  it('allows 2019 prize types only when their bonus is above 0', () => {
    const rule = makeRule({
      group_number: null,
      segment: '2-sports',
      winner_first_add: 10,
      winner_second_add: 0,
      winner_third_add: 5,
    })
    expect(getAllowedAchievementTypes(rule, '2019')).toEqual([
      'participation',
      'first_prize',
      'third_prize',
    ])
  })
})

describe('validateCertificateForRule', () => {
  it('rejects a type that belongs to the other scheme', () => {
    const rule2019 = makeRule({ winner_first_add: 10 })
    const result = validateCertificateForRule({
      rule: rule2019,
      scheme: '2024',
      achievementType: 'first_prize',
      eventLevel: 'college',
    })
    expect(result.error).toBe('Achievement type is not valid for your scheme.')

    const rule2024 = makeRule({ has_participation: false, has_winner_single: true })
    const result2019 = validateCertificateForRule({
      rule: rule2024,
      scheme: '2019',
      achievementType: 'winner_single',
      eventLevel: 'college',
    })
    expect(result2019.error).toBe('Achievement type is not valid for your scheme.')
  })

  it('rejects participation on a winners-only rule', () => {
    const rule = makeRule({ has_participation: false, has_winner_single: true })
    const result = validateCertificateForRule({
      rule,
      scheme: '2024',
      achievementType: 'participation',
      eventLevel: 'college',
    })
    expect(result.error).toBe('This achievement type is not allowed for the selected activity.')
  })

  it('rejects a tier with a 0 point value', () => {
    const rule = makeRule({
      points_l1: 0,
      points_l2: 0,
      points_l3: 0,
      points_l4: 0,
      points_l5: 0,
      points_tier_1: 25,
      points_tier_2: 15,
      points_tier_3: 0,
    })
    const result = validateCertificateForRule({
      rule,
      scheme: '2024',
      achievementType: 'tier_3',
      eventLevel: null,
    })
    expect(result.error).toBe('This achievement type is not allowed for the selected activity.')
  })

  it('requires an event level for level-based types', () => {
    const result = validateCertificateForRule({
      rule: makeRule(),
      scheme: '2024',
      achievementType: 'participation',
      eventLevel: null,
    })
    expect(result.error).toBe('Please select an event level for this achievement type.')
  })

  it('clears the event level for fixed and tier types', () => {
    const fixedRule = makeRule({
      points_l1: 0,
      points_l2: 0,
      points_l3: 0,
      points_l4: 0,
      points_l5: 0,
      points_fixed: 5,
      max_points: 5,
    })
    expect(
      validateCertificateForRule({
        rule: fixedRule,
        scheme: '2024',
        achievementType: 'fixed',
        eventLevel: 'college',
      }).value
    ).toEqual({ event_level: null })

    const tierRule = makeRule({
      points_l1: 0,
      points_l2: 0,
      points_l3: 0,
      points_l4: 0,
      points_l5: 0,
      points_tier_1: 25,
    })
    expect(
      validateCertificateForRule({
        rule: tierRule,
        scheme: '2024',
        achievementType: 'tier_1',
        eventLevel: 'national',
      }).value
    ).toEqual({ event_level: null })
  })
})

describe('validateCertificateInput', () => {
  it('clears event level for fixed and tier types', () => {
    const fixed = validateCertificateInput(
      {
        title: 'Tree planting',
        groupNumber: 1,
        subActivityCode: '1.10',
        achievementType: 'fixed',
        eventLevel: 'college',
      },
      '2024'
    )
    expect(fixed.value?.event_level).toBeNull()

    const tier = validateCertificateInput(
      {
        title: 'NCC C certificate',
        groupNumber: 1,
        subActivityCode: '1.19',
        achievementType: 'tier_1',
        eventLevel: 'state',
      },
      '2024'
    )
    expect(tier.value?.event_level).toBeNull()
  })

  it('rejects a 2019 prize type for a 2024 student', () => {
    const result = validateCertificateInput(
      {
        title: 'First prize',
        groupNumber: 1,
        subActivityCode: '1.1',
        achievementType: 'first_prize',
        eventLevel: 'college',
      },
      '2024'
    )
    expect(result.error).toBe('Achievement type is not valid for your scheme.')
  })
})

describe('calculateSuggestedPoints: early checks and level clearing', () => {
  it('returns a 400 error for a type not allowed by the rule', async () => {
    const rule = makeRule({ has_participation: false, has_winner_single: true })
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.2',
      eventLevel: 'college',
      achievementType: 'participation',
      rule,
      client: makeClient(),
    })
    expect(result.errorStatus).toBe(400)
    expect(result.error).toBe('This achievement type is not allowed for the selected activity.')
    expect(result.suggestedPoints).toBe(0)
  })

  it('clears event level for a fixed type and awards the fixed points', async () => {
    const rule = makeRule({
      sub_activity_code: '1.10',
      points_l1: 0,
      points_l2: 0,
      points_l3: 0,
      points_l4: 0,
      points_l5: 0,
      points_fixed: 5,
      max_points: 5,
    })
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.10',
      eventLevel: 'national',
      achievementType: 'fixed',
      rule,
      client: makeClient(),
    })
    expect(result.error).toBeUndefined()
    expect(result.eventLevel).toBeNull()
    expect(result.suggestedPoints).toBe(5)
  })
})

describe('calculateSuggestedPoints: 2024 40-point group cap', () => {
  it('caps points by the room left in the group', async () => {
    const rule = makeRule({ sub_activity_code: '1.1', points_l1: 10, max_points: 40 })
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.1',
      eventLevel: 'college',
      achievementType: 'participation',
      rule,
      client: makeClient({
        recordsResult: {
          data: [makeRecord(35, '1.12', 1)],
          error: null,
        },
      }),
    })
    expect(result.suggestedPoints).toBe(5)
    expect(result.message).toBe(
      'Points capped. You earn 5 (would be 10) due to the 40pt group limit.'
    )
  })

  it('gives 0 points when the group already has 40 points', async () => {
    const rule = makeRule({ sub_activity_code: '1.1', points_l1: 10, max_points: 40 })
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.1',
      eventLevel: 'college',
      achievementType: 'participation',
      rule,
      client: makeClient({
        recordsResult: {
          data: [makeRecord(40, '1.12', 1)],
          error: null,
        },
      }),
    })
    expect(result.suggestedPoints).toBe(0)
    expect(result.message).toBe('Maximum 40 points for this group already reached.')
  })

  it('does not count points from another group', async () => {
    const rule = makeRule({ sub_activity_code: '1.1', points_l1: 10, max_points: 40 })
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.1',
      eventLevel: 'college',
      achievementType: 'participation',
      rule,
      client: makeClient({
        recordsResult: {
          data: [makeRecord(40, '2.1', 2)],
          error: null,
        },
      }),
    })
    expect(result.suggestedPoints).toBe(10)
    expect(result.message).toBeUndefined()
  })
})

describe('calculateSuggestedPoints: database errors', () => {
  it('stops when the rule query fails', async () => {
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.1',
      eventLevel: 'college',
      achievementType: 'participation',
      client: makeClient({
        ruleResult: { data: null, error: { message: 'connection error' } },
      }),
    })
    expect(result.errorStatus).toBe(500)
    expect(result.error).toBe('Could not load the activity rule.')
    expect(result.suggestedPoints).toBe(0)
  })

  it('stops when the existing records query fails', async () => {
    const result = await calculateSuggestedPoints({
      profileId: 'p1',
      scheme: '2024',
      subActivityCode: '1.1',
      eventLevel: 'college',
      achievementType: 'participation',
      rule: makeRule(),
      client: makeClient({
        recordsResult: { data: null, error: { message: 'connection error' } },
      }),
    })
    expect(result.errorStatus).toBe(500)
    expect(result.error).toBe('Could not check your existing points.')
    expect(result.suggestedPoints).toBe(0)
  })
})
