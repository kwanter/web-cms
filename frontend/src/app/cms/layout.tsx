import { AuthProvider } from "@/contexts/auth-context";

/**
 * Credentialed CMS routes render dynamically per request so proxy-injected
 * cryptographic CSP nonces stamp every Next.js bootstrap script (ADR-004).
 */
export const dynamic = "force-dynamic";

export default function CmsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <AuthProvider>{children}</AuthProvider>;
}
