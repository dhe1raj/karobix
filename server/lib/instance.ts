/**
 * Runtime instance flags shared by seeding, authentication and public-demo guards.
 * Production is explicit: demo seeding is enabled only when DEMO_MODE=true.
 */
export function demoEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === "production") return env.DEMO_MODE === "true";
  return env.DEMO_MODE !== "false";
}

/** A production deployment that explicitly runs as the public demo instance. */
export function publicDemoInstance(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "production" && demoEnabled(env);
}
