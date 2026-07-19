import { beforeEach, describe, expect, it, vi } from "vitest";
import { isAdminUser } from "@/features/auth/policies";
import { getUser } from "@/features/supabase/server";
import type { SupabaseUser } from "@/features/supabase/supabase-types";
import {
  AdminAuthorizationError,
  requireAdminUser,
} from "./require-admin-user";

vi.mock("@/features/auth/policies", () => ({ isAdminUser: vi.fn() }));
vi.mock("@/features/supabase/server", () => ({ getUser: vi.fn() }));

const createUser = (email: string): SupabaseUser => ({
  id: "user-1",
  aud: "authenticated",
  role: "authenticated",
  email,
  email_confirmed_at: "2026-01-01T00:00:00.000Z",
  phone: "",
  confirmed_at: "2026-01-01T00:00:00.000Z",
  last_sign_in_at: "2026-01-01T00:00:00.000Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {
    custom_claims: {
      email,
      oid: "oid-1",
      roles: [],
      sid: "sid-1",
      tid: "tid-1",
    },
    email,
    email_verified: true,
    full_name: "Test User",
    iss: "https://example.com",
    phone_verified: false,
    preferred_username: email,
    provider_id: "provider-1",
    sub: "user-1",
  },
  identities: [],
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  is_anonymous: false,
});

describe("requireAdminUser", () => {
  beforeEach(() => {
    vi.mocked(getUser).mockReset();
    vi.mocked(isAdminUser).mockReset();
  });

  it("rejects unauthenticated requests", async () => {
    vi.mocked(getUser).mockResolvedValue(null);

    await expect(requireAdminUser()).rejects.toBeInstanceOf(
      AdminAuthorizationError,
    );
    expect(isAdminUser).not.toHaveBeenCalled();
  });

  it("rejects authenticated non-admin users", async () => {
    const user = createUser("reader@example.com");
    vi.mocked(getUser).mockResolvedValue(user);
    vi.mocked(isAdminUser).mockReturnValue(false);

    await expect(requireAdminUser()).rejects.toBeInstanceOf(
      AdminAuthorizationError,
    );
    expect(isAdminUser).toHaveBeenCalledWith(user);
  });

  it("returns the authenticated administrator", async () => {
    const user = createUser("admin@example.com");
    vi.mocked(getUser).mockResolvedValue(user);
    vi.mocked(isAdminUser).mockReturnValue(true);

    await expect(requireAdminUser()).resolves.toBe(user);
  });
});
