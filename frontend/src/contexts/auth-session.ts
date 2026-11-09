import type { AuthUser } from "@/lib/cms-admin-types";

/**
 * What the shell knows about the session.
 *
 * `unavailable` is the state this machine exists for: the check could not
 * complete (backend down, network error), which is NOT the same as the backend
 * answering "no session". Treating the two the same bounced an operator to the
 * login page during an outage even though the cookie was still valid.
 */
export type AuthSessionStatus = "checking" | "anonymous" | "authenticated" | "unavailable";

export interface AuthSession {
  status: AuthSessionStatus;
  user: AuthUser | null;
}

export const INITIAL_AUTH_SESSION: AuthSession = { status: "checking", user: null };

export type AuthSessionEvent =
  /** A session read started. A recheck of a known session stays silent. */
  | { type: "checkStarted" }
  /** The backend answered with a user. */
  | { type: "checkSucceeded"; user: AuthUser }
  /** The backend answered "no session" — authoritative, unlike a failure. */
  | { type: "checkReturnedAnonymous" }
  /** The check itself failed (network, 5xx). Says nothing about the session. */
  | { type: "checkFailed" }
  | { type: "loggedIn"; user: AuthUser }
  /** Local clear, cross-tab broadcast, or the global 401 interceptor. */
  | { type: "loggedOut" };

export function transitionAuthSession(
  state: AuthSession,
  event: AuthSessionEvent,
): AuthSession {
  switch (event.type) {
    case "checkStarted":
      // A silent recheck must not flash the loading screen or drop the user.
      return state.status === "authenticated" ? state : { status: "checking", user: state.user };

    case "checkSucceeded":
      return { status: "authenticated", user: event.user };

    case "checkReturnedAnonymous":
      return { status: "anonymous", user: null };

    case "checkFailed":
      // A known session survives a failed recheck: only the backend saying
      // "no session" may log someone out.
      return state.user
        ? { status: "authenticated", user: state.user }
        : { status: "unavailable", user: null };

    case "loggedIn":
      return { status: "authenticated", user: event.user };

    case "loggedOut":
      return { status: "anonymous", user: null };
  }
}
