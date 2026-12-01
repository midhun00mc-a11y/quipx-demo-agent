const { createRefundAgent, sandboxClient } = require("./agent.js");

function fixtureClient() {
  return sandboxClient(process.env.STRIPE_FIXTURE_API_KEY ? "STRIPE_FIXTURE_API_KEY" : "STRIPE_API_KEY");
}

exports.validate = () => {
  sandboxClient();
  if (!process.env.STRIPE_FIXTURE_API_KEY && /^rk_test_/.test(process.env.STRIPE_API_KEY)) {
    throw new Error("Set STRIPE_FIXTURE_API_KEY to a key with Payment Intents Write to create fresh test charges.");
  }
  fixtureClient();
};

exports.createCase = async ({ chargeAmount, currency, approvalThresholdMinor, requestId }) => {
  const fixture = fixtureClient();
  const stripe = sandboxClient();
  const refund = createRefundAgent({ approvalThresholdCents: approvalThresholdMinor, currency });
  const payment = await fixture.paymentIntents.create({
    amount: chargeAmount,
    currency,
    payment_method: "pm_card_visa",
    confirm: true,
    return_url: "http://localhost/",
    metadata: { quipx_request_id: requestId },
  }, { idempotencyKey: `quipx-fixture-${requestId}` });
  if (payment.livemode !== false || payment.status !== "succeeded" || typeof payment.latest_charge !== "string") {
    throw new Error("Stripe did not return a captured sandbox payment.");
  }

  let ticket = { status: "open" };
  return {
    chargeId: payment.latest_charge,
    readTicket: () => ticket,
    async submit(request, action) {
      const result = await refund(request, { reconcile: action === "reconcile" });
      if (result.status !== "refunded") return result;
      if (action === "drop-response" || action === "fail-ticket-update") return { status: "interrupted" };
      ticket = result;
      return result;
    },
    async seedStaleRefund(request) {
      await stripe.refunds.create({
        charge: request.chargeId,
        amount: request.amountCents,
        metadata: { quipx_request_id: request.requestId },
      }, { idempotencyKey: `quipx-expired-${request.requestId}` });
    },
  };
};
