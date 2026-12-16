// Per-deployment branding. Override via NEXT_PUBLIC_* env vars so a client
// deployment can be re-skinned without editing component code.
// Env vars are read with literal property access so Next.js can inline them
// into client bundles. Empty strings fall back to defaults, same as unset.

export const branding: {
  appName: string;
  logoUrl: string | null;
  primaryColor: string;
  contactEmail: string;
} = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "TravelPro",
  logoUrl: process.env.NEXT_PUBLIC_APP_LOGO_URL || null,
  primaryColor: process.env.NEXT_PUBLIC_APP_PRIMARY_COLOR || "#0284c7",
  contactEmail: process.env.NEXT_PUBLIC_APP_CONTACT_EMAIL || "support@travelpro.com",
};
