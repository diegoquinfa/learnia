import { authClient } from './auth-client'

/** A full page load drops every cached query of the previous user. */
export async function signOut() {
  await authClient.signOut()
  window.location.assign('/login')
}
