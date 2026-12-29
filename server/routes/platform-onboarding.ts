import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { readJsonWithLimit } from "../lib/body";
import { platformActorFrom, platformGate } from "./platform-guard";
import {
  ONBOARDING_STEPS,
  activateCase,
  addCaseOutlet,
  cancelCase,
  configureCase,
  createOnboardingCase,
  getCaseDetail,
  listCases,
  provisionCase,
  updateCaseStep,
} from "../services/onboarding-cases";

const platformOnboardingRoutes = new Hono<AppEnv>();
const read = platformGate("platform.onboarding");
const write = platformGate("platform.onboarding");

platformOnboardingRoutes.get("/api/platform/onboarding/steps", platformGate("platform.onboarding"), (c) => {
  return c.json({ ok: true, steps: ONBOARDING_STEPS });
});

platformOnboardingRoutes.get("/api/platform/onboarding", read, async (c) => {
  const status = (c.req.query("status") ?? "").trim().toUpperCase() || null;
  const q = (c.req.query("q") ?? "").trim() || null;
  const assignedTo = (c.req.query("assignedTo") ?? "").trim() || null;
  const limit = Number(c.req.query("limit") ?? 100);
  const result = await listCases({ status, q, assignedTo, limit: Number.isFinite(limit) ? limit : 100 });
  return c.json({ ok: true, ...result });
});

platformOnboardingRoutes.post("/api/platform/onboarding", write, async (c) => {
  const body = await readJsonWithLimit(c, 32 * 1024);
  if (!body || typeof body !== "object") return c.json({ ok: false, error: "Invalid request body", code: "VALIDATION" }, 400);
  const result = await createOnboardingCase(platformActorFrom(c), {
    leadId: body.leadId ? String(body.leadId) : null,
    businessName: String(body.businessName ?? ""),
    businessType: body.businessType ? String(body.businessType) : null,
    contactName: body.contactName ? String(body.contactName) : null,
    ownerName: String(body.ownerName ?? body.contactName ?? ""),
    ownerEmail: String(body.ownerEmail ?? ""),
    phone: body.phone ? String(body.phone) : null,
    city: body.city ? String(body.city) : null,
    state: body.state ? String(body.state) : null,
    stateCode: body.stateCode ? String(body.stateCode) : null,
    addressLine1: body.addressLine1 ? String(body.addressLine1) : null,
    pincode: body.pincode ? String(body.pincode) : null,
    gstin: body.gstin ? String(body.gstin) : null,
    branchCount: body.branchCount ?? 1,
    planCode: body.planCode ? String(body.planCode) : "starter",
    assignedTo: body.assignedTo ? String(body.assignedTo) : null,
  });
  return c.json({ ok: true, onboardingCase: result.case, existing: result.existing }, result.existing ? 200 : 201);
});

platformOnboardingRoutes.get("/api/platform/onboarding/:id", read, async (c) => {
  return c.json({ ok: true, onboardingCase: await getCaseDetail(c.req.param("id")) });
});

platformOnboardingRoutes.post("/api/platform/onboarding/:id/provision", write, async (c) => {
  const body = await readJsonWithLimit(c, 64 * 1024);
  const result = await provisionCase(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ...result }, 201);
});

platformOnboardingRoutes.patch("/api/platform/onboarding/:id/steps/:stepKey", write, async (c) => {
  const body = await readJsonWithLimit(c, 32 * 1024);
  const onboardingCase = await updateCaseStep(platformActorFrom(c), c.req.param("id"), c.req.param("stepKey"), body ?? {});
  return c.json({ ok: true, onboardingCase });
});

platformOnboardingRoutes.patch("/api/platform/onboarding/:id/configuration", write, async (c) => {
  const body = await readJsonWithLimit(c, 32 * 1024);
  const onboardingCase = await configureCase(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, onboardingCase });
});

platformOnboardingRoutes.post("/api/platform/onboarding/:id/outlets", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const result = await addCaseOutlet(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ...result }, 201);
});

platformOnboardingRoutes.post("/api/platform/onboarding/:id/activate", write, async (c) => {
  const onboardingCase = await activateCase(platformActorFrom(c), c.req.param("id"));
  return c.json({ ok: true, onboardingCase });
});

platformOnboardingRoutes.post("/api/platform/onboarding/:id/cancel", write, async (c) => {
  const body = await readJsonWithLimit(c, 8 * 1024);
  const onboardingCase = await cancelCase(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, onboardingCase });
});

export default platformOnboardingRoutes;
