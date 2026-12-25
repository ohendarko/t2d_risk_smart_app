import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const oauth2 = vi.hoisted(() => ({ ready: vi.fn(), authorize: vi.fn() }));
vi.mock("fhirclient/browser", () => ({ default: { oauth2 } }));

import {
  clearSession,
  completeSignIn,
  getClient,
  requireToken,
  type SmartClient,
  startSignIn,
} from "@/lib/smart/session";

/** A stand-in for the browser's window with only what the helper uses. */
function fakeWindow(stored: Record<string, unknown> = {}, search = "") {
  const data = new Map(
    Object.entries(stored).map(([k, v]) => [k, JSON.stringify(v)]),
  );
  return Object.assign(new EventTarget(), {
    location: { search },
    sessionStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      removeItem: (key: string) => void data.delete(key),
      size: () => data.size,
    },
  });
}

const nowSeconds = () => Math.floor(Date.now() / 1000);
const liveSession = () => ({
  SMART_KEY: "abc",
  abc: {
    tokenResponse: { access_token: "t" },
    expiresAt: nowSeconds() + 3600,
  },
});

beforeEach(() => {
  oauth2.ready.mockReset().mockResolvedValue({ isClient: true, request() {} });
  oauth2.authorize.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("getClient", () => {
  test("is null on the server, without loading fhirclient", async () => {
    expect(await getClient()).toBeNull();
    expect(oauth2.ready).not.toHaveBeenCalled();
  });

  test("is null when nobody has signed in", async () => {
    vi.stubGlobal("window", fakeWindow());
    expect(await getClient()).toBeNull();
    expect(oauth2.ready).not.toHaveBeenCalled();
  });

  test("is null after an abandoned sign-in, which leaves state but no token", async () => {
    vi.stubGlobal(
      "window",
      fakeWindow({ SMART_KEY: "abc", abc: { tokenResponse: {} } }),
    );
    expect(await getClient()).toBeNull();
  });

  test("is null once the token has expired", async () => {
    const stored = liveSession();
    stored.abc.expiresAt = nowSeconds() - 1;
    vi.stubGlobal("window", fakeWindow(stored));
    expect(await getClient()).toBeNull();
  });

  test("returns the client while the token is live", async () => {
    vi.stubGlobal("window", fakeWindow(liveSession()));
    expect(await getClient()).toMatchObject({ isClient: true });
  });
});

test("once the server has ended the session, nothing is sent without a token", async () => {
  let token: string | null = "t";
  const send = vi.fn(async () => {
    token = null; // What fhirclient does on a 401.
    throw Object.assign(new Error(), { status: 401 });
  });
  const client = requireToken({
    request: send,
    getState: () => token,
  } as unknown as SmartClient);

  await expect(client.request("Patient")).rejects.toMatchObject({ status: 401 });
  await expect(client.request("Patient")).rejects.toMatchObject({ status: 401 });
  expect(send).toHaveBeenCalledTimes(1);
});

describe("sign-in and sign-out", () => {
  test("asks for exactly the read-only user scopes, with PKCE required", async () => {
    vi.stubEnv("NEXT_PUBLIC_FHIR_ISS", "https://fhir.example/r4");
    await startSignIn();
    expect(oauth2.authorize).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "t2d-risk-smart",
        iss: "https://fhir.example/r4",
        redirectUri: "/callback",
        pkceMode: "required",
        scope:
          "openid fhirUser user/Patient.rs user/Condition.rs user/Encounter.rs user/MedicationRequest.rs user/Observation.rs",
      }),
    );
  });

  test("explains a missing server address", async () => {
    vi.stubEnv("NEXT_PUBLIC_FHIR_ISS", "");
    await expect(startSignIn()).rejects.toThrow(/NEXT_PUBLIC_FHIR_ISS/);
  });

  test("two calls exchange the one-time code only once", async () => {
    vi.stubGlobal("window", fakeWindow(liveSession()));
    await Promise.all([completeSignIn(), completeSignIn()]);
    expect(oauth2.ready).toHaveBeenCalledTimes(1);
  });

  test("opening the callback page directly says no sign-in is in progress", async () => {
    vi.stubGlobal("window", fakeWindow());
    await expect(completeSignIn()).rejects.toThrow(/No sign-in is in progress/);
    expect(oauth2.ready).not.toHaveBeenCalled();
  });

  test("a callback that yields no token is an error", async () => {
    vi.stubGlobal("window", fakeWindow({}, "?code=c&state=abc"));
    await expect(completeSignIn()).rejects.toThrow(/did not issue/);
  });

  test("clearing the session leaves nothing in storage", () => {
    const window = fakeWindow(liveSession());
    vi.stubGlobal("window", window);
    clearSession();
    expect(window.sessionStorage.size()).toBe(0);
  });
});
