import { auth } from '../firebase';

/**
 * Wrapper around fetch that attaches the signed-in user's Firebase ID token
 * as an Authorization Bearer header for protected /api/* routes.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Proceed without token; server will reject protected endpoints with 401
    }
  }
  return fetch(input, { ...init, headers });
}
