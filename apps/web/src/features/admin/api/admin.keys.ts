const root = ['admin'] as const

export const adminKeys = {
  settings: [...root, 'settings'],
  aiConfig: [...root, 'ai-config'],
  users: [...root, 'users'],
} as const
