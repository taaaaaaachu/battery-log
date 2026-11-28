import { afterEach, describe, expect, it } from "vitest";
import { isCrossSiteWrite, readCookie } from "./http";
import { saveChallenge, takeChallenge } from "./webauthn";

const req = (method: string, headers: Record<string, string> = {}) =>
  new Request("http://localhost:5173/x", { method, headers });

afterEach(() => {
  delete process.env.ORIGIN;
});

describe("isCrossSiteWrite", () => {
  it("GET は通し、POST は同じオリジンだけ通す", () => {
    expect(isCrossSiteWrite(req("GET"))).toBe(false);
    expect(isCrossSiteWrite(req("POST", { origin: "http://localhost:5173" }))).toBe(false);
    expect(isCrossSiteWrite(req("POST", { origin: "https://evil.example" }))).toBe(true);
    expect(isCrossSiteWrite(req("POST"))).toBe(true);
  });

  it("ORIGIN があればそれと比べる(cloudflared の裏ではリクエスト URL が http になる)", () => {
    process.env.ORIGIN = "https://battery.example.com";
    expect(isCrossSiteWrite(req("POST", { origin: "https://battery.example.com" }))).toBe(false);
    expect(isCrossSiteWrite(req("POST", { origin: "http://localhost:5173" }))).toBe(true);
  });
});

describe("チャレンジ", () => {
  it("Cookie で取り出せるのは1回だけ", () => {
    const setCookie = saveChallenge(req("POST"), "auth", "abc");
    const cookie = setCookie.split(";")[0];
    expect(readCookie(req("POST", { cookie: `a=1; ${cookie}` }), "wa_auth")).toBe(cookie.split("=")[1]);
    expect(takeChallenge(req("POST", { cookie }), "auth")?.challenge).toBe("abc");
    expect(takeChallenge(req("POST", { cookie }), "auth")).toBeNull();
  });
});
