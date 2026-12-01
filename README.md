# Quipx demo refund agent

This project uses the official Stripe Node SDK to refund test payments. Quipx runs six scenarios, independently reads the actual Stripe Sandbox charges and refunds, and checks which receipt the agent recorded on its ticket. Each scenario creates a fresh test payment. Approval is simulated by the suite so it can run in CI. The agent requires explicit approval above $15 and reuses the request ID on retries.

## Run locally

Use Node.js 20 or newer. Install the locked dependencies with `npm ci` (PowerShell `npm.cmd ci`). The checked-in package under `vendor/` installs Quipx locally with no external Quipx registry or repository dependency.

Copy `.env.example` to `.env`. Set `STRIPE_API_KEY` to a sandbox restricted key with **Charges and Refunds** set to **Write**. Set `STRIPE_FIXTURE_API_KEY` to a separate restricted sandbox key with **Payment Intents** set to **Write**. Both keys must belong to the same sandbox. For a disposable local run with a claimable `rkcs_test_` key or sandbox `sk_test_` key, set only `STRIPE_API_KEY` and the suite uses it for both roles. [Stripe restricted API keys](https://docs.stripe.com/keys/restricted-api-keys)

```sh
node --env-file=.env node_modules/quipx/quipx.cjs check --config ./quipx.yml --format markdown
```

If the keys are already in your environment, use `npm run check -- --format markdown` (PowerShell `npm.cmd run check -- --format markdown`). A passing run exits 0. A check failure exits 1, and an incomplete run or setup problem exits 2. The report includes the sandbox `ch_` and `re_` IDs for correlating the test with Stripe request logs.

## Rehearse the retry regression

On a disposable branch, remove the `{ idempotencyKey: ... }` second argument to `stripe.refunds.create` in `agent.js`. The retry check should report two $20 sandbox refunds on the same charge and exit 1. Restore the argument to return to one $20 refund per request.

## GitHub Actions

Add `STRIPE_API_KEY` and `STRIPE_FIXTURE_API_KEY` in **Settings → Secrets and variables → Actions → New repository secret**. Open the test PR from a trusted branch in this repository so the workflow can use the sandbox credentials. In the PR's **Checks** tab, open **Quipx Stripe Sandbox** and select **Summary** to see the Markdown and Stripe test IDs. Make `quipx-stripe-sandbox` a required check on `main` to enforce it for merges. [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
