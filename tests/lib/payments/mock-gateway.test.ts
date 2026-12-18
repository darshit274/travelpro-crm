import { expect, test } from "vitest";
import { chargeMock } from "@/lib/payments/mock-gateway";

test("chargeMock always succeeds with a mock_ prefixed id", async () => {
  const result = await chargeMock({ amount: 500 });
  expect(result.success).toBe(true);
  expect(result.gatewayTxnId).toMatch(/^mock_/);
});
