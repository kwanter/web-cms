import { adminRequest, AdminApiError, ensureCsrfToken, getCsrfTokenFromCookie } from "./core";

import type {
  ApiAuthResponse,
  ApiLoginResponse,
  LoginRequest,
  PasswordChangeRequest,
} from "@/lib/cms-admin-types";

export async function login(credentials: LoginRequest): Promise<ApiLoginResponse> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();

  return adminRequest<ApiLoginResponse>("auth/login", {
    method: "POST",
    body: credentials,
    headers: csrfToken ? { "X-XSRF-TOKEN": csrfToken } : undefined,
  });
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
