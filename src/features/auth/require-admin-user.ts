import { isAdminUser } from "@/features/auth/policies";
import { getUser } from "@/features/supabase/server";
import type { SupabaseUser } from "@/features/supabase/supabase-types";

export class AdminAuthorizationError extends Error {}

export const requireAdminUser = async (): Promise<SupabaseUser> => {
  const user = await getUser();
  if (!user || !isAdminUser(user)) {
    throw new AdminAuthorizationError("Administrator access is required.");
  }
  return user;
};
