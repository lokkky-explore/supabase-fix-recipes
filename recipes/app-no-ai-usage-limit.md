# No limit on how much AI each user can use

**Risk:** One user, a bot or a bug in a loop can run up your AI provider bill overnight, and nothing in your app stops it.

## What it means

Most AI-built apps call a model whenever a user clicks, with no idea how much that user has already used. The provider will keep serving requests until your account’s own limit, which is usually far above what your app can afford. Anthropic, for example, sets organisation spend limits by usage tier and lets you set lower limits per workspace in the Claude Console ([Anthropic rate limits](https://docs.claude.com/en/api/rate-limits)). That protects the account, but it is one cap for all your users together: when it trips, every user is cut off, not just the one who caused it.

What you need is a budget per user, checked **before** each call, plus a cap on the size of each call (`max_tokens`) and a plan for prompts that grow too long.

## Check it yourself

Search your code for every place that calls a model (`messages.create`, `chat.completions.create`, `generateContent`, `streamText`). For each one, answer three questions: is `max_tokens` set; is the user’s usage checked before the call; and what happens when the conversation is longer than the model’s context window? Any “no” or “don’t know” is this finding.

```bash
grep -rnE "messages\.create|chat\.completions\.create|generateContent|streamText|generateText" src app lib
```

## The fix

1. Keep a usage ledger in the database that users can read but never write. Only your server, using the service role, adds to it.

   ```sql
   create table public.ai_usage (
     user_id uuid not null,
     day date not null default current_date,
     tokens integer not null default 0,
     primary key (user_id, day)
   );
   alter table public.ai_usage enable row level security;
   create policy "read own usage" on public.ai_usage
     for select to authenticated
     using ((select auth.uid()) = user_id);
   ```

2. Add one function that reserves tokens and says no once the daily cap is reached. It locks the user’s row, so two requests at once cannot both slip under the cap. Only the server may call it.

   ```sql
   create function public.reserve_ai_tokens(p_user uuid, p_tokens integer, p_daily_cap integer)
   returns boolean
   language plpgsql security definer set search_path = ''
   as $$
   declare used integer;
   begin
     insert into public.ai_usage (user_id, day) values (p_user, current_date)
       on conflict do nothing;
     select tokens into used from public.ai_usage
       where user_id = p_user and day = current_date for update;
     if used + p_tokens > p_daily_cap then
       return false;
     end if;
     update public.ai_usage set tokens = tokens + p_tokens
       where user_id = p_user and day = current_date;
     return true;
   end $$;
   revoke execute on function public.reserve_ai_tokens(uuid, integer, integer) from public, anon, authenticated;
   ```

3. In the server route, reserve the most the call could cost (input estimate plus `max_tokens`) before calling the model, and refuse with a clear message when the answer is no.

   ```ts
   // server only: uses the service role client
   const maxTokens = 1024;
   const { data: allowed } = await admin.rpc("reserve_ai_tokens", {
     p_user: user.id, p_tokens: estimateInputTokens(prompt) + maxTokens, p_daily_cap: 50_000,
   });
   if (!allowed) return Response.json({ error: "Daily AI limit reached. It resets at midnight UTC." }, { status: 429 });
   const reply = await anthropic.messages.create({ model, max_tokens: maxTokens, messages });
   ```

4. Handle long conversations on purpose: keep only the last N turns or summarise older ones, and refuse input above a fixed size instead of sending it and paying for an error.

5. Set a provider-side ceiling as the last line of defence: a workspace spend limit in the Claude Console, a project budget at your other providers, and a billing alert. Treat it as the backstop, not the plan.

## What can break

A cap that is too low blocks your best users first, so start generous and watch the ledger for a week. Reserving the maximum overcounts short replies; correct it after the call by subtracting the unused tokens if that matters. Background jobs that call the model for a user must reserve too, or they bypass the cap. Days reset at midnight in the database’s time zone (UTC on Supabase by default).

## Undo it

Remove the check from the route first, then `drop function public.reserve_ai_tokens(uuid, integer, integer);` and, if you no longer want the history, `drop table public.ai_usage;`.

> Names, caps and model calls are examples. This is general guidance for one finding; it does not make an app safe on its own. Back up before changing a live database.
