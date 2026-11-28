import "server-only";
import { statsFromRow, TOWN_KEYS, type ReputationStats } from "./reputation";
import { getAnonServerSupabase } from "./supabase-server";

/**
 * A member's reputation counts, or null when they can't be read (for example
 * before `member_reputation` from supabase/schema.sql has been run): pages
 * then simply leave the reputation card out.
 */
export async function getReputation(memberId: string): Promise<ReputationStats | null> {
  try {
    const { data, error } = await getAnonServerSupabase().rpc("member_reputation", {
      p_member: memberId,
      p_town_keys: TOWN_KEYS,
    });
    return error ? null : statsFromRow(data);
  } catch {
    return null;
  }
}
