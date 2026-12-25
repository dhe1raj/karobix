import { describe, expect, test } from "bun:test";
import { staticContentType } from "../lib/static-content-type";

describe("static frontend content types", () => {
  test("serves app icons, screenshots, manifests and the service worker with their real MIME types", () => {
    expect(staticContentType("/dist/logo.svg")).toStartWith("image/svg+xml");
    expect(staticContentType("/dist/favicon-32.png")).toBe("image/png");
    expect(staticContentType("/dist/apple-touch-icon.png")).toBe("image/png");
    expect(staticContentType("/dist/product/dashboard.webp")).toBe("image/webp");
    expect(staticContentType("/dist/manifest.webmanifest")).toStartWith("application/manifest+json");
    expect(staticContentType("/dist/sw.js")).toStartWith("text/javascript");
    expect(staticContentType("/dist/assets/app.js")).toStartWith("text/javascript");
    expect(staticContentType("/dist/assets/app.css")).toStartWith("text/css");
    expect(staticContentType("/dist/index.html")).toStartWith("text/html");
    expect(staticContentType("/dist/unknown.bin")).toBe("application/octet-stream");
  });
});
