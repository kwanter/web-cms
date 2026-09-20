import { vi } from "vitest";

/**
 * Shared `vi.mock` factories for the settings-family page tests. The same
 * navigation + admin-client factories were copied into every page suite; import
 * these inside the `vi.mock` factory instead so a change applies once.
 */

export function nextNavigationMock(pathname: string) {
  return {
    useSearchParams: () => new URLSearchParams(""),
    usePathname: () => pathname,
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  };
}

export async function cmsAdminClientMock() {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );

  return {
    ...actual,
    adminRequest: vi.fn(),
    adminUpdateSettings: vi.fn(),
    adminUploadImage: vi.fn(),
  };
}
