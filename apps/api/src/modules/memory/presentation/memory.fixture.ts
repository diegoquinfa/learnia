import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

export type Env = ReturnType<typeof createTestEnv>

export async function call(env: Env, method: string, path: string, cookie: string, body?: unknown) {
  return api.request(
    path,
    {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    },
    env,
  )
}

export async function setup() {
  const env = createTestEnv()
  const adminRes = await call(env, 'POST', '/api/auth/sign-up/email', '', {
    name: 'Admin',
    email: 'admin@learnia.dev',
    password: 'password-123456',
  })
  const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!
  const makeCourse = async (title: string) => {
    const course = (await (
      await call(env, 'POST', '/api/courses', adminCookie, { title })
    ).json()) as { id: string }
    const mod = (await (
      await call(env, 'POST', `/api/courses/${course.id}/modules`, adminCookie, {
        title: 'M1',
        position: 0,
      })
    ).json()) as { id: string }
    const lesson = (await (
      await call(env, 'POST', `/api/courses/${course.id}/modules/${mod.id}/lessons`, adminCookie, {
        title: 'L1',
        position: 0,
      })
    ).json()) as { id: string }
    return { courseId: course.id, lessonId: lesson.id }
  }
  const c1 = await makeCourse('Course 1')
  const c2 = await makeCourse('Course 2')
  const inviteLearner = async (email: string) => {
    const inv = (await (
      await call(env, 'POST', '/api/invites', adminCookie, {
        courseId: c1.courseId,
        courseRole: 'student',
      })
    ).json()) as { token: string }
    const acc = await call(env, 'POST', `/api/invites/${inv.token}/accept`, '', {
      name: email,
      email,
      password: 'password-123456',
    })
    return {
      cookie: acc.headers.get('set-cookie')!.split(';')[0]!,
      userId: ((await acc.json()) as { userId: string }).userId,
    }
  }
  const learner = await inviteLearner('learner@learnia.dev')
  const other = await inviteLearner('other@learnia.dev')
  return { env, adminCookie, learner, other, ...c1, course2Id: c2.courseId, lesson2Id: c2.lessonId }
}
