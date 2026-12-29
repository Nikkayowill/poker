-- Functions no code, trigger, policy, scheduled job or other function calls any more. All were service-role only.
-- Checked against the live database and the code on 29 December 2026. No table or row is touched.
--
-- Plain drops, no cascade: if something does still depend on one, this fails and changes nothing.

-- Gold and poker, replaced by the ledgered versions and by persist_game_action.
-- spend_gold and credit_gold moved Gold without writing the ledger, so leaving them callable was a trap.
drop function if exists public.spend_gold(uuid, integer);
drop function if exists public.spend_gold_by_profile(uuid, integer);
drop function if exists public.credit_gold(uuid, integer);
drop function if exists public.open_cash_game_session(uuid, uuid, uuid, smallint, integer);
drop function if exists public.settle_cash_game_session(uuid, uuid, integer, integer);
drop function if exists public.refund_cash_game_session(uuid, uuid);
drop function if exists public.checkpoint_game_state(uuid, bigint, jsonb);
drop function if exists public.get_global_leaderboard();
drop function if exists public.global_leaderboard_entries();

-- Farm features that were removed or replaced.
drop function if exists public.turn_in_homestead_story_quest(uuid, jsonb, integer, jsonb);
drop function if exists public.write_homestead_story(uuid, jsonb, integer);
drop function if exists public.mark_homestead_museum_donation(uuid, text);
drop function if exists public.greet_homestead_npc(uuid, text, integer, date, integer[]);
drop function if exists public.claim_homestead_farm_board_reward(uuid, text, date, integer, integer);
drop function if exists public.grant_homestead_starting_bushels(uuid, integer);
drop function if exists public.adjust_homestead_soil_stock(uuid, text, integer);
drop function if exists public.move_homestead_soil_tile_group(uuid, jsonb);
drop function if exists public.stackacres_merchant_is_session_live(uuid, integer);
drop function if exists public.seal_homestead_vat(uuid, uuid, text, integer, integer, timestamptz, timestamptz);

-- Older versions left beside the ones in use. The three table ones skip the stake id or the check that the seats
-- have not changed since the caller read them.
drop function if exists public.claim_heads_up_seat(uuid, uuid, text);
drop function if exists public.claim_sit_and_go_seat(uuid, uuid, uuid);
drop function if exists public.deal_heads_up_table(uuid, uuid);
drop function if exists public.place_empire_building(uuid, uuid, text, integer, integer, integer, integer, text);
