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
