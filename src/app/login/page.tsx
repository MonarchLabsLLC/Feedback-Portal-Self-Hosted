import Link from "next/link";
import { authenticationConfigured, developmentLoginEnabled, safeReturnTo } from "@/lib/install-config";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DevLogin } from "./dev-login";
export const dynamic = "force-dynamic";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const configured = authenticationConfigured(), returnTo = safeReturnTo((await searchParams).returnTo);
  return <main className="min-h-screen flex items-center justify-center p-4"><Card className="w-full max-w-md"><CardHeader><CardTitle>Sign in to Feedback Portal</CardTitle></CardHeader><CardContent className="space-y-4">
    {configured ? <><p className="text-sm text-muted-foreground">Use the identity provider configured by your portal owner.</p><Button asChild className="w-full"><a href={"/api/auth/oidc/login?returnTo="+encodeURIComponent(returnTo)}>Continue to sign in</a></Button></> :
      <div role="status" className="space-y-2"><p>Authentication setup is incomplete.</p><p className="text-sm text-muted-foreground">The installer must configure PORTAL_ORIGIN, SESSION_SECRET, OIDC_ISSUER, OIDC_CLIENT_ID, and OWNER_BOOTSTRAP_EMAIL. Follow INSTALL.md. Portal data is not accessible until setup is complete.</p></div>}
    {developmentLoginEnabled() && <DevLogin />}<Link href="/landing" className="block text-sm underline">Back to welcome page</Link>
  </CardContent></Card></main>;
}
