import { adminRequest, AdminApiError, resetCsrfToken } from "./core";

import type {
  ApiAuthResponse,
  ApiLoginResponse,
  LoginRequest,
  PasswordChangeRequest,
} from "@/lib/cms-admin-types";

export async function login(credentials: LoginRequest): Promise<ApiLoginResponse> {
  const response = await adminRequest<ApiLoginResponse>("auth/login", {
    method: "POST",
    body: credentials,
  });
  // Regenerated authenticated sessions should fetch a fresh CSRF token on
  // the next state-changing request rather than reusing the pre-login token.
  resetCsrfToken();
  return response;
}

export async function getAuthUser(): Promise<ApiAuthResponse | null> {
  try {
    return await adminRequest<ApiAuthResponse>("auth/user");
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export function changePassword(request: PasswordChangeRequest): Promise<{ message: string }> {
  return adminRequest<{ message: string }>("auth/password", {
    method: "PUT",
    body: request,
  });
}
