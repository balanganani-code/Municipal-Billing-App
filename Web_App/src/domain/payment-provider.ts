import type { Payment } from "./models";
import { api, DomainError } from "./services";
export interface PaymentIntent {
  payment: Payment;
  redirectUrl?: string;
  expiresAt?: string;
}
export interface PaymentProvider {
  createIntent(input: {
    accountId: string;
    amount: number;
    method: string;
    idempotencyKey: string;
  }): Promise<PaymentIntent>;
}
export class ProductionPaymentProvider implements PaymentProvider {
  async createIntent(input: {
    accountId: string;
    amount: number;
    method: string;
    idempotencyKey: string;
  }) {
    return api.request<PaymentIntent>("payments", "POST", input);
  }
}
export class SandboxPaymentProvider {
  static validateOutcome(status: string) {
    if (
      !["SUCCESS", "DECLINED", "PENDING", "FAILED", "CANCELLED"].includes(
        status,
      )
    )
      throw new DomainError("INVALID_STATUS", "Invalid sandbox outcome.");
    return status;
  }
}
export function redirectToProvider(url: string) {
  const destination = new URL(url);
  const allowed = (import.meta.env.VITE_PAYMENT_REDIRECT_ORIGINS || "").split(
    ",",
  );
  if (
    destination.protocol !== "https:" ||
    !allowed.includes(destination.origin)
  )
    throw new DomainError(
      "UNTRUSTED_PAYMENT_REDIRECT",
      "The payment provider URL is not allowlisted. Configure the merchant checkout origin.",
    );
  location.assign(destination.href);
}
