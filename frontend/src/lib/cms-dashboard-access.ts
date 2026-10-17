const STAFF_DASHBOARD_ROOT = "/cms/dashboard";

const STAFF_AREA_ROOTS = [
  `${STAFF_DASHBOARD_ROOT}/posts`,
  `${STAFF_DASHBOARD_ROOT}/gallery`,
  `${STAFF_DASHBOARD_ROOT}/files`,
] as const;

export function isStaffDashboardPathAllowed(pathname: string): boolean {
  if (pathname === `${STAFF_DASHBOARD_ROOT}/password`) {
    return true;
  }

  if (STAFF_AREA_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`))) {
    return true;
  }

  return new RegExp(`^${STAFF_DASHBOARD_ROOT}/collections(?:/\\d+)?$`).test(pathname);
}
