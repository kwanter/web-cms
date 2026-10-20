// Shared same-origin alias for maintenance retry on both frontend hosts.
// The upstream remains the fixed public API; no CMS credentials are forwarded.
export { GET } from "../public/health/route";
