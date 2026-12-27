// Run only in a trusted operator environment. No arguments lists the queue.
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const [, , action, id, ...extra] = process.argv;
if (!action) {
  const { data } = await db.from("account_deletion_requests")
    .select("user_id,requested_at").order("requested_at").throwOnError();
  console.table(data);
} else {
  if (action !== "--confirm-erasure" || !/^[0-9a-f-]{36}$/i.test(id ?? "") || extra.length) {
    throw new Error("Expected --confirm-erasure followed by one queued user UUID.");
  }
  const { data: avatar } = await db.rpc("prepare_account_erasure", { p_user_id: id }).throwOnError();
  if (avatar) {
    const { error } = await db.storage.from("avatars").remove([avatar]);
    if (error) throw error;
  }
  // Auth deletion cascades to the request. Failures keep it available for retry.
  const { error } = await db.auth.admin.deleteUser(id);
  if (error) throw error;
  console.log("Auth account removed. Confirm associated data cleanup before notifying the player.");
}
