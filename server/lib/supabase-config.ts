/**
 * Server-only Supabase privileged key resolution.
 *
 * Preferred: SUPABASE_SECRET_KEY containing a new `sb_secret_...` secret key.
 * Legacy fallback: SUPABASE_SERVICE_ROLE_KEY (optional, never required when the preferred key is set).
 *
 * Never import this file from `web/` or any browser code. Never log or return the key value.
 */
export type SupabaseKeySource = "SUPABASE_SECRET_KEY" | "SUPABASE_SERVICE_ROLE_KEY";

export interface SupabaseKeyResolution {
  key: string | null;
  source: SupabaseKeySource | null;
  error: string | null;
  preferredPresent: boolean;
  legacyPresent: boolean;
  preferredValid: boolean;
  legacyValid: boolean;
}

export function isNewSupabaseSecretKey(value: string): boolean {
  return /^sb_secret_\S+$/.test(value);
}

export function resolveSupabaseSecretKey(env: Record<string, string | undefined> = process.env): SupabaseKeyResolution {
  const preferred = (env.SUPABASE_SECRET_KEY ?? "").trim();
  const legacy = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  const preferredPresent = preferred.length > 0;
  const legacyPresent = legacy.length > 0;
  const preferredValid = preferredPresent && isNewSupabaseSecretKey(preferred);
  const legacyValid = legacyPresent;

  if (preferredPresent) {
    if (!preferredValid) {
      return {
        key: null,
        source: null,
        error: "SUPABASE_SECRET_KEY is configured but is not a valid sb_secret_... key. Set the current Supabase Secret API key (starts with sb_secret_) on the server only.",
        preferredPresent,
        legacyPresent,
        preferredValid,
        legacyValid,
      };
    }
    // Prefer the current Secret API key even when the legacy key is also present.
    return {
      key: preferred,
      source: "SUPABASE_SECRET_KEY",
      error: null,
      preferredPresent,
      legacyPresent,
      preferredValid,
      legacyValid,
    };
  }

  if (legacyPresent) {
    return {
      key: legacy,
      source: "SUPABASE_SERVICE_ROLE_KEY",
      error: null,
      preferredPresent,
      legacyPresent,
      preferredValid,
      legacyValid: true,
    };
  }

  return {
    key: null,
    source: null,
    error: "Supabase server key is not configured. Set SUPABASE_SECRET_KEY (preferred, starts with sb_secret_) or the legacy SUPABASE_SERVICE_ROLE_KEY fallback on the server. Never expose it to the frontend.",
    preferredPresent,
    legacyPresent,
    preferredValid,
    legacyValid,
  };
}
