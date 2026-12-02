export const authKeys = {
  invitePreview: (token: string) => ['invite-preview', token] as const,
  inviteMembership: (courseId: string) => ['invite-membership', courseId] as const,
  oauthClient: (clientId: string) => ['oauth-client', clientId] as const,
}
