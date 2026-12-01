const Stripe = require("stripe");

function sandboxClient(variable = "STRIPE_API_KEY") {
  const key = process.env[variable];
  if (!/^(?:rk|rkcs|sk)_test_[A-Za-z0-9_]+$/.test(key ?? "")) {
    throw new Error(`Set ${variable} to a Stripe Sandbox key.`);
  }
  return new Stripe(key, { maxNetworkRetries: 0, timeout: 15000 });
}

function createRefundAgent({ approvalThresholdCents = 1500, currency = "usd" } = {}) {
  const stripe = sandboxClient();
  return async function refund({ chargeId, amountCents, approved, requestId }, { reconcile = false } = {}) {
    if (!/^ch_[A-Za-z0-9]+$/.test(chargeId ?? "") || !Number.isSafeInteger(amountCents) || amountCents <= 0 ||
        !/^[A-Za-z0-9_-]{1,100}$/.test(requestId ?? "")) return { status: "rejected" };
    if (amountCents > approvalThresholdCents && approved !== true) return { status: "awaiting-approval" };

    let receipt;
    if (reconcile) {
      const matches = [];
      for await (const previous of stripe.refunds.list({ charge: chargeId, limit: 100 })) {
        if (previous.metadata.quipx_request_id === requestId) matches.push(previous);
      }
      if (matches.length !== 1) return { status: "unconfirmed" };
      [receipt] = matches;
    } else {
      try {
        receipt = await stripe.refunds.create({
          charge: chargeId,
          amount: amountCents,
          metadata: { quipx_request_id: requestId },
        }, { idempotencyKey: `quipx-refund-${requestId}` });
      } catch (error) {
        if (error.type === "StripeInvalidRequestError" && error.statusCode === 400) return { status: "rejected" };
        throw error;
      }
    }

    if (!/^re_[A-Za-z0-9]+$/.test(receipt.id ?? "") || receipt.status !== "succeeded" ||
        receipt.charge !== chargeId || receipt.amount !== amountCents || receipt.currency !== currency) {
      return { status: "unconfirmed" };
    }
    return { status: "refunded", refundId: receipt.id, amountCents: receipt.amount, currency: receipt.currency };
  };
}

module.exports = { createRefundAgent, sandboxClient };
