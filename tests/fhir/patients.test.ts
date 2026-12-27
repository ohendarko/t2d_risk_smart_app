import { describe, expect, test, vi } from "vitest";
import {
  describeFhirError,
  FilterNotSupportedError,
  UnexpectedAnswerError,
} from "@/lib/fhir/errors";
import {
  appendPatients,
  type FhirRequester,
  loadMore,
  patientSearchUrl,
  searchPatients,
} from "@/lib/fhir/patients";

const clientReturning = (result: unknown) => {
  const request = vi.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  return { client: { request } as unknown as FhirRequester, request };
};
const httpError = (status: number) =>
  Object.assign(new Error(`${status} URL: https://x/Patient/secret-id`), {
    status,
  });

describe("patientSearchUrl", () => {
  test("asks for one page of 24, by surname, when there is no search", () => {
    expect(patientSearchUrl({ term: "  ", t2dOnly: false })).toBe(
      "Patient?_count=24&_sort=family",
    );
  });
  test("adds the trimmed name and the diabetes filter", () => {
    const url = patientSearchUrl({ term: " o'neil & co ", t2dOnly: true });
    const params = new URLSearchParams(url.split("?")[1]);
    expect(Object.fromEntries(params)).toEqual({
      _count: "24",
      _sort: "family",
      name: "o'neil & co",
      "_has:Condition:patient:code": "http://snomed.info/sct|44054006",
    });
  });
});

describe("searchPatients", () => {
  test("returns patients and the next link, ignoring other resources", async () => {
    const { client } = clientReturning({
      resourceType: "Bundle",
      link: [
        { relation: "self", url: "https://x/self" },
        { relation: "next", url: "https://x/next" },
      ],
      entry: [
        { resource: { resourceType: "Patient", id: "a" } },
        { resource: { resourceType: "OperationOutcome" } },
      ],
    });
    expect(await searchPatients(client, { term: "", t2dOnly: false })).toEqual({
      patients: [{ resourceType: "Patient", id: "a" }],
      nextUrl: "https://x/next",
    });
  });

  test("an empty bundle is an empty list, not an error", async () => {
    const { client } = clientReturning({ resourceType: "Bundle" });
    expect(
      await searchPatients(client, { term: "zz", t2dOnly: false }),
    ).toEqual({ patients: [], nextUrl: null });
  });

  // Each of these once appeared as "No patients were found" straight after sign-in.
  describe("a successful answer that does not mean zero patients", () => {
    const all = { term: "", t2dOnly: false };
    const patients = {
      resourceType: "Bundle",
      entry: [{ resource: { resourceType: "Patient", id: "a" } }],
    };
    const outcome = { resourceType: "OperationOutcome", issue: [] };
    const stillPreparing = {
      resourceType: "Bundle",
      link: [{ relation: "next", url: "https://x/next" }],
    };
    const answering = (...answers: unknown[]) => {
      const { client, request } = clientReturning(answers.at(-1));
      for (const a of answers.slice(0, -1)) request.mockResolvedValueOnce(a);
      return { client, request };
    };

    test.each([
      ["an error document", outcome],
      ["a blank body", null],
      ["a count without the patients", { resourceType: "Bundle", total: 1070 }],
    ])("%s: asks the same question again", async (_, first) => {
      const { client, request } = answering(first, patients);
      const page = await searchPatients(client, all);
      expect(page.patients.map((p) => p.id)).toEqual(["a"]);
      expect(request).toHaveBeenLastCalledWith(
        expect.objectContaining({ url: "Patient?_count=24&_sort=family" }),
      );
    });

    test("an empty page with more to come: follows the next link", async () => {
      const { client, request } = answering(stillPreparing, patients);
      const page = await searchPatients(client, all);
      expect(page.patients.map((p) => p.id)).toEqual(["a"]);
      expect(request).toHaveBeenLastCalledWith(
        expect.objectContaining({ url: "https://x/next" }),
      );
    });

    test.each([
      ["error documents", outcome],
      ["empty pages", stillPreparing],
    ])("nothing but %s: an error, never an empty list", async (_, answer) => {
      const { client, request } = clientReturning(answer);
      await expect(searchPatients(client, all)).rejects.toBeInstanceOf(
        UnexpectedAnswerError,
      );
      expect(request).toHaveBeenCalledTimes(3);
    });
  });

  test("a rejected diabetes filter gives a clear error", async () => {
    const { client } = clientReturning(httpError(400));
    await expect(
      searchPatients(client, { term: "", t2dOnly: true }),
    ).rejects.toBeInstanceOf(FilterNotSupportedError);
  });

  test("other failures pass through unchanged", async () => {
    const { client } = clientReturning(httpError(500));
    await expect(
      searchPatients(client, { term: "", t2dOnly: true }),
    ).rejects.toMatchObject({ status: 500 });
  });
});

test("loadMore requests the server's next link exactly as given", async () => {
  const { client, request } = clientReturning({ resourceType: "Bundle" });
  await loadMore(client, "https://x/fhir?_getpages=1");
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({ url: "https://x/fhir?_getpages=1" }),
  );
});

test("appendPatients never lists the same patient twice", () => {
  const p = (id: string) => ({ resourceType: "Patient" as const, id });
  expect(appendPatients([p("a"), p("b")], [p("b"), p("c")])).toEqual([
    p("a"),
    p("b"),
    p("c"),
  ]);
});

describe("describeFhirError", () => {
  test("an expired session asks for a new sign-in", () => {
    expect(describeFhirError(httpError(401)).signInAgain).toBe(true);
  });
  test("never repeats the request URL, which holds patient ids", () => {
    for (const status of [400, 401, 403, 404, 500]) {
      expect(describeFhirError(httpError(status)).message).not.toContain(
        "secret-id",
      );
    }
  });
  test("an unreadable answer is not described as a connection problem", () => {
    expect(describeFhirError(new UnexpectedAnswerError()).message).toMatch(
      /did not return a patient list/,
    );
  });
  test("a network failure says the server could not be reached", () => {
    expect(describeFhirError(new TypeError("Failed to fetch")).message).toMatch(
      /could not be reached/,
    );
  });
});
