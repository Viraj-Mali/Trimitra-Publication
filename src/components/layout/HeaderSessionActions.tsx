import { getAuthSession } from "@/lib/auth/session";
import { UserNavLinks } from "@/components/layout/StorefrontHeader";

export async function HeaderSessionActions() {
  const session = await getAuthSession();
  return (
    <UserNavLinks
      isLoggedIn={Boolean(session)}
      isAdmin={Boolean(session?.isAdmin)}
    />
  );
}
