import { describe, expect, it } from "vitest";

import {
  INITIAL_AUTH_SESSION,
  transitionAuthSession,
} from "@/contexts/auth-session";

import type { AuthSession } from "@/contexts/auth-session";
import type { AuthUser } from "@/lib/cms-admin-types";

const USER: AuthUser = {
  id: 1,
  nip: "198501012010011001",
  name: "Operator",
  role: "admin_it",
  last_login_at: null,
};

const ANONYMOUS: AuthSession = { status: "anonymous", user: null };
const AUTHENTICATED: AuthSession = { status: "authenticated", user: USER };

describe("transitionAuthSession", () => {
  it("starts by checking", () => {
    expect(INITIAL_AUTH_SESSION).toEqual({ status: "checking", user: null });
  });

  it("records the user the backend returned", () => {
    expect(
      transitionAuthSession(INITIAL_AUTH_SESSION, { type: "checkSucceeded", user: USER }),
    ).toEqual(AUTHENTICATED);
  });

  it("treats an explicit no-session answer as anonymous", () => {
    expect(
      transitionAuthSession(INITIAL_AUTH_SESSION, { type: "checkReturnedAnonymous" }),
    ).toEqual(ANONYMOUS);
  });

  it("marks an unverifiable session unavailable instead of logging out", () => {
    expect(transitionAuthSession(INITIAL_AUTH_SESSION, { type: "checkFailed" })).toEqual({
      status: "unavailable",
      user: null,
    });
  });

  it("keeps a known session through a failed recheck", () => {
    expect(transitionAuthSession(AUTHENTICATED, { type: "checkFailed" })).toEqual(AUTHENTICATED);
  });

  it("does not flash checking on a silent recheck of a known session", () => {
    expect(transitionAuthSession(AUTHENTICATED, { type: "checkStarted" })).toEqual(AUTHENTICATED);
  });

  it("re-enters checking when a check starts from unavailable", () => {
    expect(
      transitionAuthSession({ status: "unavailable", user: null }, { type: "checkStarted" }),
    ).toEqual({ status: "checking", user: null });
  });

  it("clears the session on an authoritative logout", () => {
    expect(transitionAuthSession(AUTHENTICATED, { type: "loggedOut" })).toEqual(ANONYMOUS);
  });

  it("reaches authenticated from a login", () => {
    expect(transitionAuthSession(ANONYMOUS, { type: "loggedIn", user: USER })).toEqual(
      AUTHENTICATED,
    );
  });
});
