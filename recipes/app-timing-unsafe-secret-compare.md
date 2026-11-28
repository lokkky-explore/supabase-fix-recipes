# Webhook signatures or API keys checked with ===

**Risk:** Comparing a secret with a normal equality check can leak, through response timing, how much of a guess was right.

## What it means

A normal string comparison stops at the first character that differs. In principle, an attacker who can measure response times precisely can use that to find a secret one character at a time. Network noise makes this hard in practice, but the fix costs one line, and it is the standard expectation in any security review of a webhook handler or API-key check.

Node’s `crypto.timingSafeEqual` compares two buffers in time that does not depend on where they differ. It throws if the two buffers are different lengths, so code has to handle that case first ([Node.js crypto](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)).

The bigger, related mistake is hand-rolling webhook verification at all. Payment and email providers ship a verify function in their SDKs. Use it.

## Check it yourself

Search for places where a signature, token, key or secret is compared with `===`, `==` or `!==`.

```bash
grep -rnE "(signature|secret|token|apiKey|api_key|hmac)[^=]*[!=]==?" src app lib supabase/functions
```

## The fix

1. If the provider has an SDK verify function (Stripe’s `constructEvent`, Polar’s or Svix’s webhook verify, and so on), use that and delete your own check.

2. Otherwise compare with a constant-time function. Hash both sides first: the results are always the same length, so `timingSafeEqual` never throws, and the length of the secret is not leaked either.

   ```ts
   import { createHash, createHmac, timingSafeEqual } from "node:crypto";

   const sha = (s: string) => createHash("sha256").update(s).digest();
   export const safeEqual = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

   // webhook: recompute the signature over the raw body, then compare
   const expected = createHmac("sha256", process.env.WEBHOOK_SECRET!).update(rawBody).digest("hex");
   if (!safeEqual(expected, signatureHeader ?? "")) return new Response("bad signature", { status: 401 });
   ```

3. Sign the **raw** request body exactly as received. Parsing the JSON and re-serialising it changes the bytes, and every real webhook then fails.

4. Store API keys hashed, not in plain text, and compare the hash of what was sent with the stored hash the same way.

## What can break

Verification against a re-parsed body rejects every real webhook, so test with a real event from the provider’s dashboard or CLI before you deploy. Changing how API keys are stored means existing keys must be re-issued, or migrated by hashing them in place.

## Undo it

Restore the previous comparison from version control. There is no data change unless you migrated stored keys.

> Code is an example for Node and edge runtimes that support `node:crypto`. This is general guidance for one finding; it does not make an app safe on its own.
