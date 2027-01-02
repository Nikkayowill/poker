import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const CONTAINER = process.env.STACKACRES_PG_MIGRATED_CONTAINER;
const run = promisify(execFile);

async function psql(sql: string): Promise<string> {
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-F", "|", "-q"], {
    maxBuffer: 1 << 24,
  });
  child.child.stdin!.end(sql);
  return (await child).stdout.trim();
}

describe.skipIf(!CONTAINER)("private beta on the migrated schema", () => {
  it("requires a verified owner and a current admin grant, independent of purchases and free launch", async () => {
    const token = randomUUID(), user = randomUUID(), id = randomUUID();
    const gate = (request = false) =>
      `select public.stackacres_beta_gate('${token}', ${request})->>'status';`;
    const decide = (state: string, allow: boolean) =>
      `select public.decide_stackacres_beta('${id}', '${state}', ${allow});`;
    expect(await psql(`
      begin;
      insert into auth.users (id, is_anonymous) values ('${user}', false);
      insert into player_sessions (token, display_name) values ('${token}', 'T');
      insert into profiles (id, session_token, display_name, initials, homestead_access)
        values ('${id}', '${token}', 'T', 'T', true);
      set local role service_role;
      ${gate(true)}
      update profiles set user_id = '${user}' where id = '${id}';
      ${gate(true)}
      reset role;
      update auth.users set email_confirmed_at = now(), is_anonymous = true where id = '${user}';
      ${gate(true)}
      update auth.users set is_anonymous = false where id = '${user}';
      set local role service_role;
      ${gate()}
      ${decide("pending", true)}
      ${gate(true)}
      ${gate(true)}
      ${decide("pending", true)}
      ${decide("pending", false)}
      ${gate()}
      reset role;
      update auth.users set email_confirmed_at = null where id = '${user}';
      ${gate()}
      update auth.users set email_confirmed_at = now() where id = '${user}';
      update profiles set banned = true where id = '${id}';
      ${gate()}
      update profiles set banned = false where id = '${id}';
      ${decide("approved", false)}
      ${gate(true)}
      ${decide("declined", true)}
      update profiles set user_id = null where id = '${id}';
      update profiles set user_id = '${user}' where id = '${id}';
      ${gate()}
      rollback;
    `)).toBe(["signin","verify","verify","eligible","f","pending","pending","t","f","approved",
      "verify","blocked","t","declined","t","eligible"].join("\n"));
  });

  it.each(["anon", "authenticated"])("keeps status and decisions out of the %s API", async (role) => {
    expect(await psql(`select
      has_function_privilege('${role}', 'public.stackacres_beta_gate(uuid,boolean)', 'execute'),
      has_function_privilege('${role}', 'public.decide_stackacres_beta(uuid,text,boolean)', 'execute'),
      has_schema_privilege('${role}', 'stackacres_private', 'usage'),
      has_column_privilege('${role}', 'public.profiles', 'stackacres_beta', 'update');`)).toBe("f|f|f|f");
  });
});

describe.skipIf(!CONTAINER)("beta capacity", () => {
  it("fills the last spot once and returns it on revocation", async () => {
    const ids = Array.from({ length: 16 }, () => randomUUID());
    await psql(`
      begin;
      ${ids.map((id, index) => `
        insert into auth.users (id, is_anonymous, email_confirmed_at) values ('${id}', false, now());
        insert into player_sessions (token, display_name) values ('${id}', 'Tester');
        insert into profiles (id, session_token, user_id, display_name, initials, stackacres_beta)
          values ('${id}', '${id}', '${id}', 'Tester', 'T', '${index < 14 ? "approved" : "pending"}');
      `).join("")}
      commit;
    `);
    const decide = (id: string, allow = true) => psql(`
      begin;
      set local role service_role;
      select public.decide_stackacres_beta('${id}', '${allow ? "pending" : "approved"}', ${allow});
      select pg_sleep(0.08);
      commit;
    `);
    const count = () => psql("select count(*) from profiles where stackacres_beta = 'approved';");
    const attempts = await Promise.allSettled(ids.slice(14).map((id) => decide(id)));
    expect(attempts.filter((item) => item.status === "fulfilled")).toEqual([{ status: "fulfilled", value: "t" }]);
    const denied = attempts.findIndex((item) => item.status === "rejected");
    expect(attempts[denied]).toMatchObject({ reason: { stderr: expect.stringContaining("StackAcres beta is full") } });
    expect(await count()).toBe("15");
    expect(await decide(ids[0], false)).toBe("t");
    expect(await count()).toBe("14");
    expect(await decide(ids[14 + denied])).toBe("t");
    expect(await count()).toBe("15");
  });
});
