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

describe.skipIf(!CONTAINER)("Ray's hen on the migrated schema", () => {
  it("serves one meal and gives a kept bird once, even if she leaves", async () => {
    const id = randomUUID(), token = randomUUID();
    const welcome = `select welcome_rays_hen('${id}', gen_random_uuid(), now(), now() + interval '15 minutes', 25, 4, 3);`;
    expect(await psql(`
      begin;
      insert into player_sessions (token, display_name) values ('${token}', 'T');
      insert into profiles (id, session_token, display_name, initials) values ('${id}', '${token}', 'T', 'T');
      set local role service_role;
      ${welcome}
      insert into homestead_secret_ledger(profile_id,item_id,quantity) values ('${id}','ray-supper',1);
      insert into empire_buildings(profile_id,kind,area,tx,ty,w,h) values ('${id}','coop','homestead',39,32,6,3);
      insert into homestead_fences(profile_id,tx,ty) select '${id}',x,31 from generate_series(38,41) x;
      ${welcome}
      insert into homestead_fences(profile_id,tx,ty) values ('${id}',42,31);
      ${welcome}
      insert into homestead_processing_inventory(profile_id,item,quantity) values ('${id}','wheat',2);
      ${welcome}
      ${welcome}
      select stock, permanent, yield_quantity from homestead_units where profile_id = '${id}';
      delete from homestead_units where profile_id = '${id}';
      ${welcome}
      select count(*) from homestead_units where profile_id = '${id}';
      select quantity from homestead_processing_inventory where profile_id = '${id}' and item = 'wheat';
      rollback;
    `)).toBe("ask\nhome\nshort\ngiven\ngiven\nhen|t|4\ngiven\n0\n1");
  });
  it("limits the gift to the farm service", async () => {
    expect(await psql(`select has_function_privilege(r,'public.welcome_rays_hen(uuid,uuid,timestamptz,timestamptz,integer,integer,integer)','execute')
      from unnest(array['anon','authenticated','service_role']) r;`)).toBe("f\nf\nt");
  });
});
