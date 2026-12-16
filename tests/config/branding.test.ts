import { afterEach, describe, expect, test, vi } from "vitest";

const ENV_KEYS = [
  "NEXT_PUBLIC_APP_NAME",
  "NEXT_PUBLIC_APP_LOGO_URL",
  "NEXT_PUBLIC_APP_PRIMARY_COLOR",
  "NEXT_PUBLIC_APP_CONTACT_EMAIL",
] as const;

async function loadBranding() {
  vi.resetModules();
  const mod = await import("@/config/branding");
  return mod.branding;
}

function unsetAll() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
  unsetAll();
});

test("falls back to TravelPro defaults when env vars are unset", async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_NAME", "");
  const { branding } = await import("@/config/branding");
  expect(branding.appName).toBe("TravelPro");
});

test("reads overrides from env vars when set", async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_NAME", "Acme Travel");
  vi.resetModules();
  const { branding } = await import("@/config/branding");
  expect(branding.appName).toBe("Acme Travel");
});

describe("branding defaults", () => {
  test("unset variables produce the documented defaults", async () => {
    unsetAll();
    const branding = await loadBranding();
    expect(branding).toEqual({
      appName: "TravelPro",
      logoUrl: null,
      primaryColor: "#0284c7",
      contactEmail: "support@travelpro.com",
    });
  });

  test("empty-string variables fall back to defaults", async () => {
    for (const key of ENV_KEYS) {
      vi.stubEnv(key, "");
    }
    const branding = await loadBranding();
    expect(branding).toEqual({
      appName: "TravelPro",
      logoUrl: null,
      primaryColor: "#0284c7",
      contactEmail: "support@travelpro.com",
    });
  });
});

describe("branding overrides", () => {
  test("reads all four variables when set", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_NAME", "Acme Travel");
    vi.stubEnv("NEXT_PUBLIC_APP_LOGO_URL", "https://cdn.example.com/logo.png");
    vi.stubEnv("NEXT_PUBLIC_APP_PRIMARY_COLOR", "#ff0000");
    vi.stubEnv("NEXT_PUBLIC_APP_CONTACT_EMAIL", "help@acme.example");
    const branding = await loadBranding();
    expect(branding).toEqual({
      appName: "Acme Travel",
      logoUrl: "https://cdn.example.com/logo.png",
      primaryColor: "#ff0000",
      contactEmail: "help@acme.example",
    });
  });
});
