# No rate limit on sign-up, login, password reset or paid routes

**Risk:** A script can try thousands of passwords, flood your users’ inboxes with reset emails, or hammer the route that costs you money.

## What it means

Supabase Auth already limits its own endpoints. Sign-ups and sign-ins default to 30 requests per 5 minutes per IP address. Each user can request a magic link, sign-up confirmation or password reset once every 60 seconds. With the built-in email provider, the whole project can only send 2 emails an hour, which is why real apps switch to custom SMTP. You can change these limits under Authentication, Rate Limits ([Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)).

Those limits stop at Supabase’s door. Your own API routes, server actions and Edge Functions (the ones that call an AI model, send an email or charge a card) have no limit unless you add one. When you do add one, a common mistake is reading the caller’s IP from the `X-Forwarded-For` header without checking who set it. Anyone can send that header, so a limiter that trusts it can be dodged by changing it on every request. Express warns that with `trust proxy` set to `true` the client’s IP is taken from the left-most `X-Forwarded-For` entry, which the client controls unless your proxy overwrites it ([Express behind proxies](https://expressjs.com/en/guide/behind-proxies.html)).

## Check it yourself

1. Open Authentication, Rate Limits in the Supabase dashboard and note each value. Any you raised far above the defaults while testing is part of this finding.
2. List every server route that sends email or SMS, calls an AI model, or touches payments, and check each one for a limit.
3. Search for the spoofable header pattern.

```bash
grep -rnE "x-forwarded-for|trust proxy|req\.ip|headers\.get\(.x-real-ip" src app lib supabase/functions
```

## The fix

1. Put the Supabase Auth limits back near their defaults, and set up custom SMTP so you are not stuck at 2 emails an hour.

2. Add a limiter to each expensive route, keyed on the signed-in user’s id first and the IP address second. A user id cannot be spoofed with a header.

   ```ts
   // one example with Upstash Redis; any shared store works, in-memory does not on serverless
   const limiter = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "1 m") });
   const key = user?.id ?? clientIp(request);
   const { success } = await limiter.limit(`ai:${key}`);
   if (!success) return new Response("Too many requests, try again in a minute.", { status: 429 });
   ```

3. Read the client IP only from what your host guarantees. On Vercel, use the platform’s own IP helper or header, not the raw left-most `X-Forwarded-For` entry. On Express, set `trust proxy` to the number of proxies you actually run (`app.set("trust proxy", 1)`), never a blanket `true`.

4. Give login and password reset a per-account limit as well as per IP, so one attacker spread over many IP addresses still cannot run through a single account’s password.

## What can break

Limits keyed on IP address alone lock out whole offices, schools and mobile networks that share one address. That is why the user id comes first. A limit kept in memory does nothing on serverless hosts, because each request can land on a fresh instance, so use a shared store. Set limits from real usage: too tight and your own front end, which may call a route several times per page, trips them.

## Undo it

Remove the limiter call from the route, or raise its numbers. Supabase Auth limits go back to any value from the same dashboard page.

> Library names and numbers are examples. This is general guidance for one finding; it does not make an app safe on its own.
