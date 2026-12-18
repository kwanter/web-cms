import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Ticket-005 — the SIPP admin client must use safe HTTP methods.
//
// These tests drive the REAL transport (no adminRequest mock): the fetch
// stub only replaces the network, so the CSRF bootstrap, the method, and the
// headers are the production code path.

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Fresh module instance per test: the CSRF bootstrap promise is module
 * state, so a cached one would hide the preflight from the next case.
 */
async function importSipp() {
  vi.resetModules();
  return (await import("./sipp")) as typeof import("./sipp");
}

const PING_PAYLOAD = {
  reachable: true,
  host: "1.1.1.1",
  resolved_ips: ["1.1.1.1"],
  private_ip: false,
  http_status: 200,
  key: { configured: true, sent: true, valid: true },
  message: "SIPP web dapat dijangkau dari hosting",
};

const STATUS_PAYLOAD = {
  data: {
    id: 7,
    integration_name: "sipp",
    source: "https://1.1.1.1/sipp",
    status: "running" as const,
    items_synced: null,
    error_message: null,
    started_at: "2026-10-20T09:00:00+08:00",
    finished_at: null,
    meta: null,
  },
  stats: { total: 3, active: 2 },
};

function endpointCalls(
  fetchMock: ReturnType<typeof vi.fn<typeof fetch>>,
): Array<[RequestInfo | URL, RequestInit | undefined]> {
  return fetchMock.mock.calls.filter(
    ([target]) => !String(target).includes("auth/csrf-token"),
  ) as Array<[RequestInfo | URL, RequestInit | undefined]>;
}

function csrfCalls(
  fetchMock: ReturnType<typeof vi.fn<typeof fetch>>,
): Array<[RequestInfo | URL, RequestInit | undefined]> {
  return fetchMock.mock.calls.filter(([target]) =>
    String(target).includes("auth/csrf-token"),
  ) as Array<[RequestInfo | URL, RequestInit | undefined]>;
}

describe("pingSippServer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends the reachability probe as a POST", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (target) => {
      if (String(target).includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "token" });
      }
      return jsonResponse(PING_PAYLOAD);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { pingSippServer } = await importSipp();

    const result = await pingSippServer();

    expect(result.reachable).toBe(true);
    expect(result.key.valid).toBe(true);

    const calls = endpointCalls(fetchMock);
    expect(calls).toHaveLength(1);
    expect(String(calls[0]?.[0])).toContain("admin/sipp-schedules/ping");
    // The probe performs an outbound third-party request, so the admin API
    // call may not be a GET.
    expect(calls[0]?.[1]?.method).toBe("POST");
  });

  it("bootstraps the CSRF token and sends the header on the POST probe", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (target) => {
      if (String(target).includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "token" });
      }
      return jsonResponse(PING_PAYLOAD);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { pingSippServer } = await importSipp();

    await pingSippServer();

    // A POST needs the JSON CSRF bootstrap first, then the X-CSRF-TOKEN header.
    expect(csrfCalls(fetchMock)).toHaveLength(1);

    const calls = endpointCalls(fetchMock);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]?.method).toBe("POST");
    expect(new Headers(calls[0]?.[1]?.headers).get("X-CSRF-TOKEN")).toBe("token");
  });

  it("returns the ping envelope unchanged", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (target) => {
      if (String(target).includes("auth/csrf-token")) {
        return jsonResponse({ csrf_token: "token" });
      }
      return jsonResponse(PING_PAYLOAD);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { pingSippServer } = await importSipp();

    await expect(pingSippServer()).resolves.toEqual(PING_PAYLOAD);
  });
});

describe("getSippScheduleStatus", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reads the status with a plain GET and no CSRF bootstrap", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(STATUS_PAYLOAD));
    vi.stubGlobal("fetch", fetchMock);

    const { getSippScheduleStatus } = await importSipp();

    const status = await getSippScheduleStatus();

    expect(status.data?.status).toBe("running");
    expect(status.stats).toEqual({ total: 3, active: 2 });

    // A read stays a read: one GET, no CSRF preflight, no token header.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(csrfCalls(fetchMock)).toHaveLength(0);

    const calls = endpointCalls(fetchMock);
    expect(calls).toHaveLength(1);
    expect(String(calls[0]?.[0])).toContain("admin/sipp-schedules/status");
    expect(calls[0]?.[1]?.method ?? "GET").toBe("GET");
    expect(new Headers(calls[0]?.[1]?.headers).get("X-CSRF-TOKEN")).toBeNull();
  });
});
