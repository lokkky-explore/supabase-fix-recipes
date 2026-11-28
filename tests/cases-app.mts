// Cases for the app-layer recipes. Most are dashboard steps or app code, which
// this harness does not run; the two with SQL are tested for real.
export default (A: string, B: string, _NOTES: string, ok: any) => {
  const docOnly = { pre: "", after: async () => ["app-layer recipe: no SQL to run (code and dashboard steps are not tested)"] };
  return {
    "app-no-spend-cap": docOnly,
    "app-no-rate-limit": docOnly,
    "app-backups-never-restored": docOnly,
    "app-timing-unsafe-secret-compare": docOnly,
    "app-guessable-tokens": {
      pre: `create table public.invites (id serial primary key, token text default (floor(random()*1e9))::text, used_at timestamptz);
            insert into public.invites (used_at) values (null), (now());`,
      expectCheckBefore: 1,
      expectCheckAfter: 0,
      after: async (c: any) => {
        const r = (await c.db.query("select token, used_at from public.invites order by id")).rows;
        const fresh = (await c.db.query("insert into public.invites default values returning token")).rows[0].token;
        const uuid = /^[0-9a-f-]{36}$/;
        return [
          `unused token rotated: ${uuid.test(r[0].token) ? "yes" : "no (bad)"}`,
          `used token left alone: ${uuid.test(r[1].token) ? "no (bad)" : "yes"}`,
          `new default is a uuid: ${uuid.test(fresh) ? "yes" : "no (bad)"}`,
        ];
      },
    },
    "app-no-ai-usage-limit": {
      pre: "",
      after: async (c: any) => {
        const reserve = (n: number) => c.db.query(`select public.reserve_ai_tokens('${A}', ${n}, 1000) as ok`).then((r: any) => r.rows[0].ok);
        const first = await reserve(600), second = await reserve(600), third = await reserve(400);
        await c.db.exec(`insert into public.ai_usage (user_id, tokens) values ('${B}', 5)`);
        return [
          `600 of 1000: ${first ? "allowed" : "refused (bad)"}`,
          `600 more: ${second ? "allowed (bad)" : "refused"}`,
          `400 more (exactly the cap): ${third ? "allowed" : "refused (bad)"}`,
          `A reads own usage=${await c.count("authenticated", { sub: A }, "select * from public.ai_usage")} (want 1)`,
          `user calls reserve: ${await ok(c.as("authenticated", { sub: A }, `select public.reserve_ai_tokens('${A}', 1, 1000000)`), "blocked")}`,
          `rows a user can reset=${(await c.as("authenticated", { sub: A }, `update public.ai_usage set tokens = 0 where user_id = '${A}' returning 1`)).length} (want 0)`,
          `A tokens after reset attempt=${(await c.db.query(`select tokens from public.ai_usage where user_id = '${A}'`)).rows[0].tokens} (want 1000)`,
        ];
      },
    },
  };
};
