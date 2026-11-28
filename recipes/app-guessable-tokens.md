# Invite, reset or API tokens made with Math.random

**Risk:** Someone who sees a few of your tokens can work out the next ones, then use another person’s invite, reset link or API key.

## What it means

`Math.random()` in JavaScript and `random()` in Postgres are built for games and sampling, not secrets. MDN says it plainly: Math.random “does not provide cryptographically secure random numbers. Do not use them for anything related to security” ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/random)). AI code generators still reach for it when asked for “a random invite code”, often cut down to six or eight characters, which also makes the code short enough to guess outright.

A token is a password your app hands out. It needs to come from a secure source and be long enough that guessing is hopeless.

## Check it yourself

Run this in the Supabase SQL editor. Each row is a column whose default value is built from Postgres’s `random()`. Then search your code for `Math.random` near words like token, code, invite, reset or key.

```sql
select table_name, column_name, column_default
from information_schema.columns
where table_schema = 'public'
  and column_default ~* 'random\(\)'
order by 1, 2;
```

## The fix

1. Make the database default secure. `gen_random_uuid()` is built into Postgres and draws from a secure source. It assumes a text column named token on an invites table.

   ```sql
   alter table public.invites
     alter column token set default gen_random_uuid()::text;
   ```

2. Replace every token that has not been used yet, because the old ones may already be predictable. Anyone holding an old invite link will need a new one.

   ```sql
   update public.invites
   set token = gen_random_uuid()::text
   where used_at is null;
   ```

3. In app code, swap `Math.random()` for the platform’s secure generator. Both work in browsers, Node 19+ and edge runtimes.

   ```ts
   // was: Math.random().toString(36).slice(2, 8)
   const token = crypto.randomUUID();
   // or, for a shorter URL-safe token with 128 bits of randomness:
   const bytes = crypto.getRandomValues(new Uint8Array(16));
   const short = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
   ```

4. Give tokens an expiry and make them single use: store `expires_at` and `used_at`, and refuse a token that is used or out of date.

## What can break

Rotating unused tokens in step 2 invalidates every invite and reset link already sent. Send fresh ones, or skip step 2 for links that expire within the hour. Longer tokens can overflow a column with a length limit (`varchar(8)`) or a form field sized for six characters, so check both.

## Undo it

To restore the old default, set it back from the value the check showed, for example `alter table public.invites alter column token set default (floor(random()*1e9))::text;`. Only do this as a stop-gap: it brings the guessable tokens back. Rotated tokens cannot be restored, and should not be.

> Table and column names are examples. This is general guidance for one finding; it does not make an app safe on its own. Back up before changing a live database.
