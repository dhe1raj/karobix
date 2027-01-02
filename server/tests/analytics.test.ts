import { describe, expect, test } from "bun:test";
import {
  buildClickParams,
  buildPageViewParams,
  classifyClick,
  createEventGate,
  isTrackedHost,
  isWhatsAppHref,
  isValidMeasurementId,
  sanitizeEventParams,
  sanitizeLinkUrl,
  sanitizePageLocation,
  sanitizePath,
} from "../../web/src/marketing/analytics-core";

describe("GA4 host and ID rules", () => {
  test("tracking runs only on karobix.in", () => {
    expect(isTrackedHost("karobix.in")).toBe(true);
    expect(isTrackedHost("KAROBIX.IN")).toBe(true);
    expect(isTrackedHost("karobix.in.")).toBe(true);
    expect(isTrackedHost("www.karobix.in")).toBe(false);
    expect(isTrackedHost("app.karobix.in")).toBe(false);
    expect(isTrackedHost("demo.karobix.in")).toBe(false);
    expect(isTrackedHost("localhost")).toBe(false);
    expect(isTrackedHost("127.0.0.1")).toBe(false);
    expect(isTrackedHost("karobix.in.evil.test")).toBe(false);
    expect(isTrackedHost("")).toBe(false);
    expect(isTrackedHost(undefined)).toBe(false);
  });

  test("measurement ID must be a GA4 G- ID", () => {
    expect(isValidMeasurementId("G-ABC12345")).toBe(true);
    expect(isValidMeasurementId("  G-1234  ")).toBe(true);
    expect(isValidMeasurementId("g-abc12345")).toBe(true);
    expect(isValidMeasurementId("")).toBe(false);
    expect(isValidMeasurementId("G-")).toBe(false);
    expect(isValidMeasurementId("UA-12345-1")).toBe(false);
    expect(isValidMeasurementId("G-AB CD")).toBe(false);
    expect(isValidMeasurementId(undefined)).toBe(false);
  });
});

describe("privacy-safe URL and path cleanup", () => {
  test("paths drop query strings and hashes", () => {
    expect(sanitizePath("https://karobix.in/contact/?email=a@b.com#form")).toBe("/contact/");
    expect(sanitizePath("/book-demo?phone=9999999999")).toBe("/book-demo");
    expect(sanitizePath("pricing")).toBe("/pricing");
    expect(sanitizePath("")).toBe("/");
    expect(sanitizePath("tel:+916305863738")).toBe("/");
    expect(sanitizePath("/a//b")).toBe("/a/b");
  });

  test("link URLs keep only safe parts", () => {
    expect(sanitizeLinkUrl("tel:+91 63058 63738")).toBe("tel:+916305863738");
    expect(sanitizeLinkUrl("mailto:hello@karobix.in?subject=My%20order%20123")).toBe("mailto:hello@karobix.in");
    expect(sanitizeLinkUrl("https://wa.me/916305863738?text=Order%20ABC")).toBe("https://wa.me/916305863738");
    expect(sanitizeLinkUrl("https://karobix.in/contact/?email=secret@example.com#x")).toBe("https://karobix.in/contact/");
    expect(sanitizeLinkUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeLinkUrl("")).toBe("");
  });

  test("page_location stays on the https marketing origin without query data", () => {
    expect(sanitizePageLocation("https://karobix.in/pricing/?email=a@b.com")).toBe("https://karobix.in/pricing/");
    expect(sanitizePageLocation("http://karobix.in/pricing/")).toBe("https://karobix.in/pricing/");
    expect(sanitizePageLocation("https://app.karobix.in/dashboard")).toBe("");
    expect(sanitizePageLocation("https://karobix.in.evil.test/")).toBe("");
    expect(sanitizePageLocation("javascript:alert(1)")).toBe("");
  });
});

describe("click classification", () => {
  test("phone, email, WhatsApp, demo and ordinary links", () => {
    expect(classifyClick("tel:+916305863738")).toBe("phone_click");
    expect(classifyClick("mailto:hello@karobix.in")).toBe("email_click");
    expect(classifyClick("https://wa.me/916305863738")).toBe("whatsapp_click");
    expect(classifyClick("https://api.whatsapp.com/send?phone=916305863738&text=hi")).toBe("whatsapp_click");
    expect(classifyClick("https://web.whatsapp.com/send?phone=916305863738")).toBe("whatsapp_click");
    expect(classifyClick("https://chat.whatsapp.com/abc")).toBe("whatsapp_click");
    expect(classifyClick("https://www.whatsapp.com/")).toBe("whatsapp_click");
    expect(classifyClick("whatsapp:+916305863738")).toBe("whatsapp_click");
    expect(classifyClick("https://demo.karobix.in/?ref=site")).toBe("demo_click");
    expect(classifyClick("https://demo.karobix.in/login")).toBe("demo_click");
    expect(classifyClick("/book-demo")).toBe("demo_cta_click");
    expect(classifyClick("/book-demo/?utm_source=site")).toBe("demo_cta_click");
    expect(classifyClick("/pricing")).toBeNull();
    expect(classifyClick("https://app.karobix.in/login")).toBeNull();
    expect(classifyClick("javascript:alert(1)")).toBeNull();
    expect(classifyClick("")).toBeNull();
  });

  test("WhatsApp detection does not match lookalike domains", () => {
    expect(isWhatsAppHref("https://wa.me.evil.test/")).toBe(false);
    expect(isWhatsAppHref("https://notwhatsapp.com/")).toBe(false);
    expect(isWhatsAppHref("https://wa.me/916305863738?text=Order%20ABC")).toBe(true);
  });
});

describe("analytics payload allowlist", () => {
  test("only approved keys leave the browser", () => {
    const clean = sanitizeEventParams({
      page_path: "/contact/?email=a@b.com",
      page_location: "https://karobix.in/contact/?phone=9999999999",
      page_title: "  Contact   KAROBIX  ",
      link_url: "mailto:hello@karobix.in?subject=Order%20123",
      form_type: "contact_form",
      source_page: "/contact/?name=Asha",
      name: "Asha Rao",
      email: "asha@example.com",
      phone: "+919999999999",
      message: "My order details",
      reference: "REQ-12345",
      order: { id: 42 },
      duplicate: true,
    });
    expect(clean).toEqual({
      page_path: "/contact/",
      page_location: "https://karobix.in/contact/",
      page_title: "Contact KAROBIX",
      link_url: "mailto:hello@karobix.in",
      form_type: "contact_form",
      source_page: "/contact/",
    });
    const serialized = JSON.stringify(clean);
    for (const secret of ["Asha", "asha@example.com", "9999999999", "order details", "REQ-12345", "duplicate"]) {
      expect(serialized).not.toContain(secret);
    }
  });

  test("page_view and click payloads are canonical and clean", () => {
    expect(buildPageViewParams("/book-demo/?name=Asha", "Book a demo | KAROBIX")).toEqual({
      page_path: "/book-demo/",
      page_location: "https://karobix.in/book-demo/",
      page_title: "Book a demo | KAROBIX",
    });
    expect(buildClickParams("tel:+91 63058 63738", "/contact/?email=a@b.com")).toEqual({
      link_url: "tel:+916305863738",
      page_path: "/contact/",
    });
  });
});

describe("duplicate event gate", () => {
  test("blocks repeated keys inside the cooldown", () => {
    const gate = createEventGate(1000);
    expect(gate.shouldSend("phone_click|tel:+916305863738|/", 1000)).toBe(true);
    expect(gate.shouldSend("phone_click|tel:+916305863738|/", 1100)).toBe(false);
    expect(gate.shouldSend("phone_click|tel:+916305863738|/contact/", 1100)).toBe(true);
    expect(gate.shouldSend("email_click|mailto:hello@karobix.in|/", 1100)).toBe(true);
    expect(gate.shouldSend("phone_click|tel:+916305863738|/", 2100)).toBe(true);
  });

  test("a permanent gate allows a form key to convert once per session", () => {
    const gate = createEventGate(Number.POSITIVE_INFINITY);
    expect(gate.shouldSend("demo_request|demo|key-1", 1)).toBe(true);
    expect(gate.shouldSend("demo_request|demo|key-1", 99999999)).toBe(false);
    expect(gate.shouldSend("demo_request|demo|key-2", 2)).toBe(true);
    expect(gate.shouldSend("contact_form_submit|contact|key-1", 3)).toBe(true);
    gate.reset();
    expect(gate.shouldSend("demo_request|demo|key-1", 4)).toBe(true);
  });

  test("empty keys are ignored", () => {
    const gate = createEventGate(1000);
    expect(gate.shouldSend("", 0)).toBe(false);
  });
});
