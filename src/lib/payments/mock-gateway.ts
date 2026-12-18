import { randomUUID } from "crypto";

/**
 * Stand-in for a real payment gateway (Stripe, etc.) — always succeeds.
 * Swapping this for a real gateway later only touches this file and
 * `recordPayment`'s call site.
 */
export async function chargeMock({
  amount,
}: {
  amount: number;
}): Promise<{ success: true; gatewayTxnId: string }> {
  void amount;
  return Promise.resolve({ success: true, gatewayTxnId: `mock_${randomUUID()}` });
}
