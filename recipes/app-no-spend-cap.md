# No spend cap or billing alert on the services the app runs on

**Risk:** A traffic spike, an attack or a runaway loop turns into a bill you only see at the end of the month.

## What it means

Every paid service an app runs on bills by usage beyond its plan, and the defaults differ. Most only stop usage if you switch that on, and an alert tells you without stopping anything. Three examples, checked against each vendor’s docs on 2026-11-28:

- **Supabase:** the Spend Cap is a Pro Plan setting. When it is on, usage past the plan’s quota is refused until the next billing cycle. It covers items such as egress, storage, Edge Function calls and monthly active users, but **not** compute, read replicas, point-in-time recovery, IPv4 or custom domains. Supabase also notes it cannot set budgets per item or send notifications at a threshold ([Supabase cost control](https://supabase.com/docs/guides/platform/cost-control)).
- **Vercel:** Spend Management is free on Pro. A budget sends a notification or webhook, and only stops usage if you turn on *Pause production deployments*. Vercel checks spend every few minutes, so the stop can land after the budget is passed ([Vercel spend management](https://vercel.com/docs/spend-management)).
- **AI providers:** Anthropic has an organisation spend limit per usage tier, and lower limits can be set per workspace ([Anthropic rate limits](https://docs.claude.com/en/api/rate-limits)). Check the equivalent at every provider you use.

## Check it yourself

List every service with a card on file. For each one, write down three things: is a hard cap on, at what amount, and who gets an alert at what amount. Then open each billing page and confirm it.

```text
Service      Hard cap on?   Cap amount   Alert at   Alert goes to
Supabase     Spend Cap ?    plan quota   n/a        -
Vercel       Pause prod ?   USD __       USD __     ___@
AI provider  limit ?        USD __       USD __     ___@
```

## The fix

1. **Supabase:** in the organisation’s billing page, under Cost Control, turn the Spend Cap on unless you have a reason to pay for over-use. Watch the organisation’s usage page, because the cap sends no warning.

2. **Vercel:** in Settings, Billing, Spend Management, add a team budget a little below the most you would accept, add your email, and turn on *Pause production deployments* if a paused site is better than the bill.

3. **AI providers:** set a monthly spend limit for the workspace or project your app’s key belongs to, below the organisation limit, and a billing alert at about half of it. Give the production app its own key in its own workspace, so a limit on it does not stop your own tools.

4. **Everything else** (email sending, SMS, maps, storage): find the cap or alert on each billing page, or record that none exists and keep a calendar reminder to check usage weekly.

5. Write the amounts down in your README or runbook, so the next person, or AI assistant, knows where the stops are.

## What can break

A hard cap is a planned outage: when it trips, the service stops for everyone, including paying users. With the Supabase Spend Cap on, over-quota usage is refused, and consistent over-use can lead to restrictions under its fair use policy. A paused Vercel project serves nothing until you resume it. Set caps above normal peaks, and make sure the alert reaches a person well before the cap.

## Undo it

Each setting is a switch on the same billing page: turn the Supabase Spend Cap off, delete or raise the Vercel budget, raise the provider limit. Nothing is lost by changing them.

> Plan names, limits and menu paths change. Check them against each vendor’s current docs. This is general guidance for one finding; it does not make an app safe on its own.
