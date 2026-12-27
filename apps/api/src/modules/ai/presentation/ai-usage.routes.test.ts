import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { AiUsageRepository } from '../infrastructure/ai-usage.repository'

async function registerUser(
  env: ReturnType<typeof createTestEnv>,
  email: string,
  name: string,
  inviteToken?: string,
) {
  const url = inviteToken
    ? `http://localhost/api/invites/${encodeURIComponent(inviteToken)}/accept`
    : 'http://localhost/api/auth/sign-up/email'
  const res = await api.request(
    url,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'password1234', name }),
    },
    env,
  )
  expect([200, 201]).toContain(res.status)
  const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? ''
  const data = (await res.json()) as { userId?: string; user?: { id: string } }
  return { userId: data.userId ?? data.user?.id ?? '', cookie }
}

async function createInviteToken(
  env: ReturnType<typeof createTestEnv>,
  adminCookie: string,
  role: 'creator' | 'learner' = 'learner',
) {
  const res = await api.request(
    'http://localhost/api/invites',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ instanceRole: role, maxUses: 5 }),
    },
    env,
  )
  expect(res.status).toBe(201)
  const data = (await res.json()) as { token: string }
  return data.token
}

describe('AI usage analytics routes & repository', () => {
  it('enforces auth and RBAC boundaries and isolates user personal usage', async () => {
    const env = createTestEnv()
    const admin = await registerUser(env, 'admin@example.com', 'Admin User')
    const invite = await createInviteToken(env, admin.cookie, 'learner')
    const alice = await registerUser(env, 'alice@example.com', 'Alice', invite)
    const bob = await registerUser(env, 'bob@example.com', 'Bob', invite)

    // Seed a course and lesson for attribution
    const courseRes = await api.request(
      'http://localhost/api/courses',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: admin.cookie },
        body: JSON.stringify({ title: 'Distributed Systems', description: 'Core concepts' }),
      },
      env,
    )
    expect(courseRes.status).toBe(201)
    const course = (await courseRes.json()) as { id: string }

    const modRes = await api.request(
      `http://localhost/api/courses/${course.id}/modules`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: admin.cookie },
        body: JSON.stringify({ title: 'Consensus' }),
      },
      env,
    )
    expect(modRes.status).toBe(201)
    const mod = (await modRes.json()) as { id: string }

    const lessonRes = await api.request(
      `http://localhost/api/courses/${course.id}/modules/${mod.id}/lessons`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: admin.cookie },
        body: JSON.stringify({ title: 'Raft Basics', contentMarkdown: '# Raft' }),
      },
      env,
    )
    expect(lessonRes.status).toBe(201)
    const lesson = (await lessonRes.json()) as { id: string }

    const repo = new AiUsageRepository(env.DB)
    // Two calls in the same hour for Alice (instance key, same course & lesson) -> merges via UPSERT
    await repo.recordUsage({
      userId: alice.userId,
      keySource: 'instance',
      provider: 'openai',
      model: 'gpt-4o-mini',
      feature: 'tutor',
      courseId: course.id,
      lessonId: lesson.id,
      conversationCount: 1,
      usage: { promptTokens: 1_000, completionTokens: 500, totalTokens: 1_500 },
      at: new Date('2026-12-27T10:15:00Z'),
    })
    await repo.recordUsage({
      userId: alice.userId,
      keySource: 'instance',
      provider: 'openai',
      model: 'gpt-4o-mini',
      feature: 'tutor',
      courseId: course.id,
      lessonId: lesson.id,
      conversationCount: 0,
      usage: { promptTokens: 2_000, completionTokens: 1_000, totalTokens: 3_000 },
      at: new Date('2026-12-27T10:45:00Z'),
    })

    // Bob uses his own BYOK key in a different hour & provider
    await repo.recordUsage({
      userId: bob.userId,
      keySource: 'user',
      provider: 'anthropic',
      model: 'claude-sonnet-4-5-20250929',
      feature: 'tutor',
      courseId: course.id,
      lessonId: lesson.id,
      conversationCount: 1,
      usage: { promptTokens: 4_000, completionTokens: 1_000, totalTokens: 5_000 },
      at: new Date('2026-12-27T12:10:00Z'),
    })

    // 1. Unauthenticated requests are rejected
    expect((await api.request('http://localhost/api/ai/usage', {}, env)).status).toBe(401)
    expect((await api.request('http://localhost/api/admin/ai-usage', {}, env)).status).toBe(401)

    // 2. Non-admin cannot access admin analytics
    const forbidden = await api.request(
      'http://localhost/api/admin/ai-usage',
      { headers: { cookie: alice.cookie } },
      env,
    )
    expect(forbidden.status).toBe(403)

    // 3. Alice sees ONLY her own usage on /api/ai/usage and never receives byUser
    const aliceRes = await api.request(
      'http://localhost/api/ai/usage?granularity=hour&from=2026-12-27T00:00:00Z&to=2026-12-27T23:00:00Z',
      { headers: { cookie: alice.cookie } },
      env,
    )
    expect(aliceRes.status).toBe(200)
    const aliceReport = (await aliceRes.json()) as {
      summary: { requests: number; conversations: number; totalTokens: number }
      timeline: Array<{ bucket: string; requests: number; totalTokens: number }>
      byCourse: Array<{ courseId: string; courseTitle: string | null }>
      byUser?: unknown
    }
    expect(aliceReport.byUser).toBeUndefined()
    expect(aliceReport.summary).toMatchObject({
      requests: 2,
      conversations: 1,
      totalTokens: 4_500,
    })
    expect(aliceReport.timeline).toHaveLength(1)
    expect(aliceReport.timeline[0]).toMatchObject({
      bucket: '2026-12-27T10',
      requests: 2,
      totalTokens: 4_500,
    })
    expect(aliceReport.byCourse[0]).toMatchObject({
      courseId: course.id,
      courseTitle: 'Distributed Systems',
    })

    // 4. Super admin sees all users, courses, lessons, and can filter by keySource
    const adminRes = await api.request(
      'http://localhost/api/admin/ai-usage?granularity=day&from=2026-12-27&to=2026-12-27',
      { headers: { cookie: admin.cookie } },
      env,
    )
    expect(adminRes.status).toBe(200)
    const adminReport = (await adminRes.json()) as {
      summary: {
        requests: number
        conversations: number
        totalTokens: number
        estimatedCostMicroUsd: number
        pricedRequests: number
        unpricedRequests: number
      }
      byProviderModel: Array<{ keySource: string; provider: string; model: string }>
      byUser: Array<{ userId: string; userName: string | null; totalTokens: number }>
      byCourse: Array<{ courseId: string; courseTitle: string | null; totalTokens: number }>
      byLesson: Array<{ lessonId: string; lessonTitle: string | null; totalTokens: number }>
    }
    expect(adminReport.summary).toMatchObject({
      requests: 3,
      conversations: 2,
      totalTokens: 9_500,
      pricedRequests: 3,
      unpricedRequests: 0,
    })
    expect(adminReport.summary.estimatedCostMicroUsd).toBeGreaterThan(0)
    expect(adminReport.byUser).toHaveLength(2)
    expect(adminReport.byUser[0]).toMatchObject({
      userId: bob.userId,
      userName: 'Bob',
      totalTokens: 5_000,
    })
    expect(adminReport.byCourse[0]).toMatchObject({
      courseId: course.id,
      courseTitle: 'Distributed Systems',
      totalTokens: 9_500,
    })
    expect(adminReport.byLesson[0]).toMatchObject({
      lessonId: lesson.id,
      lessonTitle: 'Raft Basics',
      totalTokens: 9_500,
    })

    // 5. Filtering by keySource=byok returns only Bob's BYOK usage
    const byokRes = await api.request(
      'http://localhost/api/admin/ai-usage?granularity=month&from=2026-12-01&to=2026-12-31&keySource=byok',
      { headers: { cookie: admin.cookie } },
      env,
    )
    expect(byokRes.status).toBe(200)
    const byokReport = (await byokRes.json()) as {
      summary: { requests: number; totalTokens: number }
      timeline: Array<{ bucket: string }>
      byProviderModel: Array<{ keySource: string; provider: string }>
    }
    expect(byokReport.summary).toMatchObject({ requests: 1, totalTokens: 5_000 })
    expect(byokReport.timeline[0]?.bucket).toBe('2026-12')
    expect(byokReport.byProviderModel[0]).toMatchObject({
      keySource: 'byok',
      provider: 'anthropic',
    })
  })
})
