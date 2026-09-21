import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * Route-handler-level proof of the §5.2 contract: a request for a Pod the
 * caller doesn't belong to is denied with 403/404, never a 500 or a silent
 * empty 200. These mock the Supabase client at the boundary each route
 * actually calls (auth.getUser / from / rpc), so they exercise the real
 * application-layer authorization code in each route file.
 *
 * This does NOT replace supabase/tests/rls_default_deny.sql, which proves
 * the database-level RLS policies themselves -- that suite needs a running
 * Supabase stack (`supabase test db`), which this sandbox doesn't have
 * (no Docker daemon). See /docs/decisions.md.
 */

type FakeUser = { id: string } | null;

function makeFakeSupabase(opts: {
  user: FakeUser;
  membershipRow?: { pod_id: string } | null;
  rpc?: { data?: unknown; error?: { message: string } | null };
}) {
  const queryResult = { data: opts.membershipRow ?? null, error: null };
  const builder = {
    select: () => builder,
    eq: () => builder,
    limit: () => builder,
    maybeSingle: async () => queryResult,
    single: async () => queryResult,
  };

  return {
    auth: {
      getUser: async () =>
        opts.user
          ? { data: { user: opts.user }, error: null }
          : { data: { user: null }, error: { message: "no session" } },
    },
    from: () => builder,
    rpc: async () => opts.rpc ?? { data: null, error: null },
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

async function withFakeClient<T>(config: Parameters<typeof makeFakeSupabase>[0], run: () => Promise<T>) {
  const { createClient } = await import("@/lib/supabase/server");
  vi.mocked(createClient).mockResolvedValue(makeFakeSupabase(config) as never);
  return run();
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe("GET /api/dashboard", () => {
  it("returns 401 for a signed-out request", async () => {
    const { GET } = await import("@/app/api/dashboard/route");
    const res = await withFakeClient({ user: null }, () => GET());
    expect(res.status).toBe(401);
  });

  it("returns 404, not 500 or empty 200, for a user with no Pod membership row", async () => {
    const { GET } = await import("@/app/api/dashboard/route");
    const res = await withFakeClient({ user: { id: "user-a" }, membershipRow: null }, () => GET());
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });
});

describe("PATCH /api/settings/pod", () => {
  it("returns 404 for a user with no Pod membership row (not another Pod's data)", async () => {
    const { PATCH } = await import("@/app/api/settings/pod/route");
    const request = new NextRequest("http://localhost/api/settings/pod", {
      method: "PATCH",
      body: JSON.stringify({ anniversaryDate: "2020-01-01" }),
    });
    const res = await withFakeClient({ user: { id: "user-a" }, membershipRow: null }, () => PATCH(request));
    expect(res.status).toBe(404);
  });
});

describe("POST /api/pods/[id]/dissolve", () => {
  it("returns 403, not 500, when the SECURITY DEFINER function rejects a non-member", async () => {
    const { POST, DISSOLVE_CONFIRMATION_PHRASE } = await import("@/app/api/pods/[id]/dissolve/route");
    const request = new NextRequest("http://localhost/api/pods/other-pod/dissolve", {
      method: "POST",
      body: JSON.stringify({ confirmationPhrase: DISSOLVE_CONFIRMATION_PHRASE }),
    });
    const res = await withFakeClient(
      { user: { id: "user-a" }, rpc: { data: null, error: { message: "forbidden" } } },
      () => POST(request, { params: Promise.resolve({ id: "other-pod" }) })
    );
    expect(res.status).toBe(403);
  });
});

describe("POST /api/pods/[id]/key", () => {
  it("returns 403, not 500, when the SECURITY DEFINER function rejects a non-member", async () => {
    const { POST } = await import("@/app/api/pods/[id]/key/route");
    const request = new NextRequest("http://localhost/api/pods/other-pod/key", {
      method: "POST",
      body: JSON.stringify({ publicKey: "abc" }),
    });
    const res = await withFakeClient(
      { user: { id: "user-a" }, rpc: { data: null, error: { message: "forbidden" } } },
      () => POST(request, { params: Promise.resolve({ id: "other-pod" }) })
    );
    expect(res.status).toBe(403);
  });
});
