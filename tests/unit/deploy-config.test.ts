import { afterEach, describe, expect, it, vi } from "vitest";
import { allowedEmails, isEmailAllowed, isHostedDeployment, supabaseKeyFromEnv } from "@/lib/deploy-config";

afterEach(() => vi.unstubAllEnvs());

describe("deployment config", () => {
  it("allows everyone when ALLOWED_EMAILS is empty", () => {
    vi.stubEnv("ALLOWED_EMAILS", "");
    expect(isEmailAllowed("anyone@example.com")).toBe(true);
  });

  it("restricts to the allow-list, case-insensitively", () => {
    vi.stubEnv("ALLOWED_EMAILS", " Me@Example.com , other@example.com");
    expect(allowedEmails()).toEqual(["me@example.com", "other@example.com"]);
    expect(isEmailAllowed("me@example.com")).toBe(true);
    expect(isEmailAllowed("ME@EXAMPLE.COM ")).toBe(true);
    expect(isEmailAllowed("stranger@example.com")).toBe(false);
    expect(isEmailAllowed(null)).toBe(false);
  });

  it("accepts either the anon or the publishable Supabase key", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
    expect(supabaseKeyFromEnv()).toBe("sb_publishable_x");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    expect(supabaseKeyFromEnv()).toBe("anon");
  });

  it("detects Vercel", () => {
    vi.stubEnv("VERCEL", "1");
    expect(isHostedDeployment()).toBe(true);
    vi.stubEnv("VERCEL", "");
    expect(isHostedDeployment()).toBe(false);
  });
});

describe("supabaseConfigProblem", () => {
  const set = (url: string, key: string) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", key);
  };
  it("accepts a correct configuration and trims whitespace", async () => {
    const { supabaseConfigProblem } = await import("@/lib/deploy-config");
    set(" https://abcdefgh.supabase.co/ ", " sb_publishable_D6NAE0jNQ66j4VtaV9bNZg_9b9Hvmbq \n");
    expect(supabaseConfigProblem()).toBeNull();
  });
  it("flags a shortened key with an ellipsis", async () => {
    const { supabaseConfigProblem } = await import("@/lib/deploy-config");
    set("https://abcdefgh.supabase.co", "sb_publishable_D6NAE0j…");
    expect(supabaseConfigProblem()).toMatch(/shortened/);
  });
  it("flags a secret key and a bad URL", async () => {
    const { supabaseConfigProblem } = await import("@/lib/deploy-config");
    set("https://abcdefgh.supabase.co", "sb_secret_abcdefghijklmnopqrstuvwxyz0123");
    expect(supabaseConfigProblem()).toMatch(/secret key/);
    set("abcdefgh.supabase.co", "sb_publishable_D6NAE0jNQ66j4VtaV9bNZg_9b9Hvmbq");
    expect(supabaseConfigProblem()).toMatch(/should look like/);
  });
});

describe("two keys set", () => {
  it("uses whichever key is valid and names the bad variable otherwise", async () => {
    const { supabaseConfigProblem, supabaseKeyFromEnv } = await import("@/lib/deploy-config");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefgh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_D6NAE0j…");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_D6NAE0jNQ66j4VtaV9bNZg_9b9Hvmbq");
    expect(supabaseConfigProblem()).toBeNull();
    expect(supabaseKeyFromEnv()).toBe("sb_publishable_D6NAE0jNQ66j4VtaV9bNZg_9b9Hvmbq");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(supabaseConfigProblem()).toMatch(/^NEXT_PUBLIC_SUPABASE_ANON_KEY contains a "…" at position 23 of 23/);
  });
});
