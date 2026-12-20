import { afterEach, expect, test, vi } from "vitest";

const createSignedUrlMock = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    storage: { from: () => ({ createSignedUrl: createSignedUrlMock }) },
  })),
}));

const { getSignedDocumentUrl } = await import("@/lib/documents/signed-url");

afterEach(() => {
  vi.clearAllMocks();
});

test("signs a real storage path via Supabase Storage", async () => {
  createSignedUrlMock.mockResolvedValue({ data: { signedUrl: "https://signed.example/x" }, error: null });

  const result = await getSignedDocumentUrl("bookings/b1/uuid-ticket.pdf");

  expect(createSignedUrlMock).toHaveBeenCalledWith("bookings/b1/uuid-ticket.pdf", 3600);
  expect(result).toBe("https://signed.example/x");
});

test("returns null when signing fails", async () => {
  createSignedUrlMock.mockResolvedValue({ data: null, error: { message: "not found" } });

  expect(await getSignedDocumentUrl("bookings/b1/missing.pdf")).toBeNull();
});

test("passes a legacy full http(s) URL straight through instead of trying to sign it as a storage path", async () => {
  const legacyUrl = "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";

  const result = await getSignedDocumentUrl(legacyUrl);

  expect(result).toBe(legacyUrl);
  expect(createSignedUrlMock).not.toHaveBeenCalled();
});
