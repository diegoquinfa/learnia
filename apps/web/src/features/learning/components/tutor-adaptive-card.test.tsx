import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import type { AdaptivePlan, AdaptiveRecommendation } from '@learnia/domain'
import { Button } from '#/shared/ui/button'
import { TutorAdaptiveCardView } from './tutor-adaptive-card'

vi.mock('#/shared/api/client', () => ({ errorMessage: () => 'Error' }))

type Node = ReactElement<Record<string, unknown> & { children?: ReactNode }>

const nodes = (tree: ReactNode): Node[] =>
  Children.toArray(tree).flatMap((node) =>
    isValidElement<Node['props']>(node) ? [node, ...nodes(node.props.children)] : [],
  )

const textOf = (tree: ReactNode): string =>
  Children.toArray(tree)
    .map((node) =>
      isValidElement<Node['props']>(node) ? textOf(node.props.children) : String(node),
    )
    .join('')

const recommendation = (
  overrides: Partial<AdaptiveRecommendation> = {},
): AdaptiveRecommendation => ({
  concept: 'third-person agreement',
  kind: 'targeted_review',
  difficulty: 'foundational',
  reasonCode: 'recent_mistake',
  dueAt: 1,
  unaidedStreak: 0,
  ...overrides,
})

const planWith = (nextRecommendation: AdaptiveRecommendation | null): AdaptivePlan => ({
  nextRecommendation,
  dueItems: [],
  skippedItems: [],
  hasSufficientEvidence: true,
})

function render(
  plan: AdaptivePlan,
  handlers = {
    onStart: vi.fn(),
    onSkip: vi.fn(),
    onRestore: vi.fn(),
  },
) {
  const tree = TutorAdaptiveCardView({ plan, ...handlers })
  const buttons = nodes(tree).filter((node) => node.type === Button)
  const button = (label: string) =>
    buttons.find((node) => textOf(node.props.children).startsWith(label))
  return {
    copy: textOf(tree),
    button,
    click: (label: string) => (button(label)!.props.onClick as () => void)(),
    handlers,
  }
}

it('offers a diagnostic at standard difficulty when evidence is insufficient', () => {
  const next = recommendation({
    kind: 'diagnostic',
    difficulty: 'standard',
    reasonCode: 'insufficient_evidence',
  })
  const view = render(planWith(next))
  expect(view.copy).toContain('third-person agreement')
  expect(view.copy).toContain('Standard')
  expect(view.copy).toContain('not enough scored evidence')
  view.click('Start diagnostic')
  expect(view.handlers.onStart).toHaveBeenCalledWith(next)
})

it('explains a targeted review after a recent mistake and starts in review', () => {
  const next = recommendation()
  const view = render(planWith(next))
  expect(view.copy).toContain('Foundational')
  expect(view.copy).toContain('recent mistake')
  view.click('Start review')
  expect(view.handlers.onStart).toHaveBeenCalledWith(next)
})

it('explains a spaced review that is due', () => {
  const view = render(
    planWith(
      recommendation({
        kind: 'spaced_review',
        difficulty: 'standard',
        reasonCode: 'spaced_due',
        unaidedStreak: 1,
      }),
    ),
  )
  expect(view.copy).toContain('Standard')
  expect(view.copy).toContain('time for spaced review')
  expect(view.button('Start review')).toBeDefined()
})

it('labels a stretch recommendation after unaided success', () => {
  const view = render(
    planWith(
      recommendation({
        kind: 'progressive_challenge',
        difficulty: 'stretch',
        reasonCode: 'ready_for_stretch',
        unaidedStreak: 2,
      }),
    ),
  )
  expect(view.copy).toContain('Stretch')
  expect(view.copy).toContain('harder version')
})

it('skips the recommended concept without starting a review', () => {
  const view = render(planWith(recommendation()))
  view.click('Skip')
  expect(view.handlers.onSkip).toHaveBeenCalledWith('third-person agreement')
  expect(view.handlers.onStart).not.toHaveBeenCalled()
})

it('restores a skipped concept', () => {
  const plan = planWith(null)
  plan.skippedItems = [
    {
      id: 's1',
      userId: 'u1',
      courseId: 'course',
      lessonId: 'lesson',
      concept: 'articles',
      skippedUntil: 2,
      createdAt: 1,
      updatedAt: 1,
    },
  ]
  const view = render(plan)
  expect(view.copy).toContain('articles')
  view.click('Restore')
  expect(view.handlers.onRestore).toHaveBeenCalledWith('articles')
})

it('shows a calm caught-up state with sufficient evidence and nothing due', () => {
  const view = render(planWith(null))
  expect(view.copy).toContain('All caught up')
  expect(view.copy).toContain('Nothing is due right now.')
  expect(view.button('Start review')).toBeUndefined()
  expect(view.button('Skip')).toBeUndefined()
})

it('stops offering a recommendation once it was started, until the plan moves on', () => {
  const next = recommendation()
  const handlers = { onStart: vi.fn(), onSkip: vi.fn(), onRestore: vi.fn() }
  const started = TutorAdaptiveCardView({
    plan: planWith(next),
    startedConcept: 'third-person agreement',
    ...handlers,
  })
  expect(textOf(started)).not.toContain('third-person agreement')
  expect(nodes(started).some((node) => node.type === Button)).toBe(false)
  const moved = TutorAdaptiveCardView({
    plan: planWith(recommendation({ concept: 'negatives with not' })),
    startedConcept: 'third-person agreement',
    ...handlers,
  })
  expect(textOf(moved)).toContain('negatives with not')
})
