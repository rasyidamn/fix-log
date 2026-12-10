import { getCurrentUser, isAdmin } from "@/server/auth/dal";
import { UserMenuButton } from "./user-menu-button";

/** Menu akun di footer sidebar. Dibaca saat request (di dalam Suspense). */
export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <UserMenuButton name={user.name} username={user.username} admin={isAdmin(user)} />;
}
