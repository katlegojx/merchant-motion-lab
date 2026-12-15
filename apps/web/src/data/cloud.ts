import {
  createStoreProduct,
  normaliseProductInput,
  type ProductInput,
} from "@refiner/contract";

import { getSupabase } from "../lib/supabase";
import {
  CLOUD_STATUS_IN_STOCK,
  CLOUD_STATUS_TRASHED,
  rowFields,
  rowToProduct,
  type ProductRow,
} from "./cloudProducts";
import { createLocalRepository } from "./local";
import { writeEvent, type EventAction } from "./productEvents";
import type { Product, ShopRepository, Member, MemberRole } from "./types";

/** The one plain line a failed cloud write shows. */
export const CLOUD_FAIL_LINE =
  "Saved on this phone only. The shop did not get it.";

/** The shop's own words when a Staff member tries to change a price. */
export const PRICE_GUARD_LINE =
  "Only a manager can change a price or a category.";

/** The shop's refusal shows as it is; any other failure gets the plain line. */
function problemLine(caught: unknown): string {
  const raw = caught instanceof Error ? caught.message : "";
  return /only a manager can change a price or a category/i.test(raw)
    ? PRICE_GUARD_LINE
    : CLOUD_FAIL_LINE;
}

/**
 * Ids whose last cloud write failed. The phone copy is the truth for these, so
 * a cloud read must not replace it.
 */
const PENDING_KEY = "merchant.cloud.pending.v1";

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local_${String(Date.now())}_${Math.random().toString(16).slice(2)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function pendingIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function savePending(ids: Set<string>): void {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify([...ids]));
  } catch {
    // A blocked store only costs the note; the line itself is still on the phone.
  }
}

function markPending(id: string): void {
  const ids = pendingIds();
  ids.add(id);
  savePending(ids);
}

function clearPending(id: string): void {
  const ids = pendingIds();
  if (!ids.delete(id)) return;
  savePending(ids);
}

/** The plain input a shelf line carries. */
function inputOf(product: Product): ProductInput {
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty: product.qty,
    buy: product.buy,
    sell: product.sell,
    expiry: product.expiry,
    note: product.note,
  };
}

const ROW_COLUMNS =
  "id, name, barcode, quantity, expiry_date, status, size, price, category, created_by, updated_by";

const PLAN_COLUMNS = "store_id, plan_json, updated_at";

/**
 * The shop's shelf in `public.products`, with a copy on this phone.
 *
 * Every write lands on the phone first and the cloud second. If the cloud says
 * no, the line stays and the app says so; the person's work is never lost, and
 * a cloud row is never deleted — a cleared line gets `status = trashed`.
 * The writes also add one row to the shop's log in `product_events`.
 */
export function createCloudRepository(
  uid: string,
  email: string,
  fullName: string,
  onProblem: (line: string) => void,
): ShopRepository {
  const local = createLocalRepository({ seed: false });
  // The profile's full name, else the part before the @ in the email.
  const actorName = fullName.trim() || email.split("@")[0]?.trim() || email;

  /** One row in the shop's log. A failed log row never spoils the shelf write. */
  async function log(
    action: EventAction,
    productId: string,
    productName: string,
    fromStatus: string | null,
    toStatus: string,
    amount: number | null,
  ): Promise<void> {
    try {
      await writeEvent({
        product_id: productId,
        product_name: productName,
        action,
        from_status: fromStatus,
        to_status: toStatus,
        actor_id: uid,
        actor_email: email,
        amount,
        actor_name: actorName,
      });
    } catch (caught) {
      console.warn("[refiner] event write failed", caught);
    }
  }

  /** Fetch the planogram from Supabase. */
  async function fetchPlanogram(storeId: string): Promise<any> {
    const { data, error } = await getSupabase()
      .from("planogram")
      .select(PLAN_COLUMNS)
      .eq("store_id", storeId)
      .maybeSingle();
    if (error) throw error;
    return data; // { store_id, plan_json, updated_at } or null when shop has no planogram row yet
  }

  /** Save the planogram to Supabase. */
  async function savePlanogramToSupabase(storeId: string, plan: any): Promise<void> {
    const { error } = await getSupabase()
      .from("planogram")
      .upsert({ store_id: storeId, plan_json: plan, updated_at: new Date().toISOString() });
    if (error) throw error;
  }

  async function fetchRows(): Promise<ProductRow[]> {
    const { data, error } = await getSupabase()
      .from("products")
      .select(ROW_COLUMNS);
    if (error) throw new Error(error.message);
    return (data ?? []) as ProductRow[];
  }

  async function insertRow(
    id: string,
    input: ProductInput,
    createdBy: string,
  ): Promise<void> {
    const { error } = await getSupabase()
      .from("products")
      .insert({ id, ...rowFields(input), created_by: createdBy || uid });
    if (error) throw new Error(error.message);
  }

  /** Returns false when no row carries that id. */
  async function updateRow(
    id: string,
    input: ProductInput,
    patch: Record<string, unknown> = {},
  ): Promise<boolean> {
    const { data, error } = await getSupabase()
      .from("products")
      .update({ ...rowFields(input), ...patch, updated_by: uid })
      .eq("id", id)
      .select("id");
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  async function report(caught: unknown, id: string): Promise<void> {
    console.warn("[refiner] cloud write failed", caught);
    markPending(id);
    onProblem(problemLine(caught));
  }

  /** Bring the cloud shelf onto this phone, without losing phone-only lines. */
  async function syncFromCloud(
    storeId: string,
    current: () => Product[],
  ): Promise<void> {
    let rows: ProductRow[];
    try {
      rows = await fetchRows();
    } catch (caught) {
      console.warn("[refiner] cloud read failed", caught);
      return;
    }

    const pending = pendingIds();
    const onCloud = new Set(rows.map((row) => row.id));

    for (const row of rows) {
      if (pending.has(row.id)) continue;
      let product: Product | null = null;
      try {
        product = rowToProduct(row);
      } catch (caught) {
        // One unreadable row must not hide the rest of the shelf.
        console.warn("[refiner] cloud row skipped", row.id, caught);
        continue;
      }
      if (product) {
        // Same id and same fields: the phone copy is replaced by the shop copy.
        await local.restoreProduct(storeId, product);
        continue;
      }
      // Cleared in the cloud: hide it here too, but never delete a cloud row.
      const copy = current().find((entry) => entry.id === row.id);
      if (copy) await local.removeProduct(storeId, copy);
    }

    // Lines the cloud does not have wait on this phone, so a failed write is
    // never thrown away by the next start.
    for (const product of current()) {
      if (!onCloud.has(product.id)) markPending(product.id);
    }
  }

  return {
    ...local,

    async listStores(signedUid) {
      const stores = await local.listStores(signedUid);
      if (stores.length > 0) return stores;
      // A new phone still needs a shop to hold the cloud shelf.
      return [await local.createStore(signedUid, "My shop")];
    },

    watchProducts(storeId, onData, onError) {
      let latest: Product[] = [];
      const offLocal = local.watchProducts(
        storeId,
        (list) => {
          latest = list;
          onData(list);
        },
        onError,
      );
      void syncFromCloud(storeId, () => latest).catch((caught: unknown) => {
        console.warn("[refiner] cloud sync failed", caught);
      });
      return offLocal;
    },

    async createProduct(storeId, createdBy, input) {
      const clean = normaliseProductInput(input);
      const product: Product = {
        ...createStoreProduct(clean, { createdBy: createdBy || uid, now: nowIso() }),
        id: newId(),
      };
      // The phone keeps the line first, so a failed cloud write loses nothing.
      await local.restoreProduct(storeId, product);
      try {
        await insertRow(product.id, clean, createdBy);
        clearPending(product.id);
        await log(
          "add",
          product.id,
          clean.name,
          null,
          CLOUD_STATUS_IN_STOCK,
          clean.qty,
        );
      } catch (caught) {
        await report(caught, product.id);
      }
    },

    async updateProduct(storeId, product, input) {
      const clean = normaliseProductInput(input);
      await local.updateProduct(storeId, product, clean);
      try {
        const touched = await updateRow(product.id, clean);
        // A line the cloud never got is inserted now instead of failing again.
        if (!touched) await insertRow(product.id, clean, product.createdBy);
        clearPending(product.id);

        // One log row per kind of change, so a count and a new date both show.
        if (clean.qty !== product.qty) {
          await log(
            "count",
            product.id,
            clean.name,
            null,
            CLOUD_STATUS_IN_STOCK,
            clean.qty,
          );
        }
        if (clean.expiry !== product.expiry) {
          await log(
            "date",
            product.id,
            clean.name,
            null,
            CLOUD_STATUS_IN_STOCK,
            clean.qty,
          );
        }
        if (clean.sell !== product.sell) {
          await log(
            "markdown",
            product.id,
            clean.name,
            null,
            CLOUD_STATUS_IN_STOCK,
            clean.qty,
          );
        }
      } catch (caught) {
        await report(caught, product.id);
      }
    },

    async removeProduct(storeId, product) {
      await local.removeProduct(storeId, product);
      try {
        const { error } = await getSupabase()
          .from("products")
          .update({ status: CLOUD_STATUS_TRASHED, updated_by: uid })
          .eq("id", product.id);
        if (error) throw new Error(error.message);
        await log(
          "clear",
          product.id,
          product.name,
          CLOUD_STATUS_IN_STOCK,
          CLOUD_STATUS_TRASHED,
          product.qty,
        );
      } catch (caught) {
        console.warn("[refiner] cloud clear failed", caught);
        onProblem(problemLine(caught));
      }
    },

    async restoreProduct(storeId, product) {
      await local.restoreProduct(storeId, product);
      const clean = normaliseProductInput(inputOf(product));
      try {
        const touched = await updateRow(product.id, clean, {
          status: CLOUD_STATUS_IN_STOCK,
        });
        if (!touched) await insertRow(product.id, clean, product.createdBy);
        clearPending(product.id);
        await log(
          "undo",
          product.id,
          clean.name,
          CLOUD_STATUS_TRASHED,
          CLOUD_STATUS_IN_STOCK,
          null,
        );
      } catch (caught) {
        await report(caught, product.id);
      }
    },

    watchPlanogram(storeId: string, onData: (plan: any) => void, onError: (err: Error) => void) {
      let latestPlan: any = null;
      const offFirestore = fetchPlanogram(storeId).then((planogram) => {
        latestPlan = planogram ? planogram.plan_json : null;
        onData(latestPlan);
      }).catch((err) => {
        onError(err instanceof Error ? err : new Error("Unreadable planogram."));
      });
      // Fall back to phone copy if Firestore has no planogram row yet
      const offLocal = local.watchPlanogram(storeId, (list) => {
        if (latestPlan !== null) onData(latestPlan);
        else onData(list);
      }, onError);
      // When Firestore recovers, switch back to it after 5 seconds
      const timer = window.setTimeout(() => {
        offLocal();
      }, 5000);
      // Return unsubscribe function to stop listening
      return () => {
        window.clearTimeout(timer);
        offFirestore.catch(() => {});
        offLocal();
      };
    },

    async addMember(storeId: string, memberUid: string, role: MemberRole, addedBy: string) {
      await local.addMember(storeId, memberUid, role, addedBy);
      const { error } = await getSupabase()
        .from("store_members")
        .insert({ store_id: storeId, user_id: memberUid, role, created_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },

    async setMemberRole(storeId: string, member: Member, role: MemberRole) {
      await local.setMemberRole(storeId, member, role);
      const { error } = await getSupabase()
        .from("store_members")
        .update({ role }).eq("user_id", member.uid).eq("store_id", storeId);
      if (error) throw new Error(error.message);
    },

    async removeMember(storeId: string, member: Member) {
      await local.removeMember(storeId, member);
      const { error } = await getSupabase()
        .from("store_members")
        .delete().eq("user_id", member.uid).eq("store_id", storeId);
      if (error) throw new Error(error.message);
    },

    async restoreMember(storeId: string, member: Member) {
      await local.restoreMember(storeId, member);
      const { error } = await getSupabase()
        .from("store_members")
        .upsert({ store_id: storeId, user_id: member.uid, role: member.role, created_at: member.createdAt || new Date().toISOString() }, { onConflict: "store_id,user_id" });
      if (error) throw new Error(error.message);
    },

    /** Accept any pending team invites for the signed-in user's email */
    async acceptPendingInvites(uid: string, email: string): Promise<void> {
      const { data, error } = await getSupabase()
        .from("team_invites")
        .select("*")
        .eq("email", email.toLowerCase().trim())
        .is("accepted_at", null)
        .limit(1);
      if (error) throw error;
      if (!data || data.length === 0) return;

      const invite = data[0];
      // Add the user as a member with the invited role
      await local.addMember(invite.store_id, uid, invite.role, uid);
      // Mark the invite as accepted
      const { error: updateError } = await getSupabase()
        .from("team_invites")
        .update({ accepted_at: new Date().toISOString(), accepted_by: uid })
        .eq("id", invite.id);
      if (updateError) throw updateError;
    },

    /** Create a pending team invite for a new member */
    async createTeamInvite(storeId: string, email: string, role: "manager" | "staff", invitedBy: string): Promise<string> {
      const normalizedEmail = email.toLowerCase().trim();
      const { data, error } = await getSupabase()
        .from("team_invites")
        .insert({ store_id: storeId, email: normalizedEmail, role, invited_by: invitedBy, accepted_at: null, created_at: new Date().toISOString() })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },

    /** List all pending invites for a store */
    async listPendingInvites(storeId: string): Promise<Array<{ id: string; storeId: string; email: string; role: "manager" | "staff"; invitedBy: string; createdAt: string; acceptedAt: string | null; acceptedBy: string | null }>> {
      const { data, error } = await getSupabase()
        .from("team_invites")
        .select("id, store_id, email, role, invited_by, created_at, accepted_at, accepted_by")
        .eq("store_id", storeId)
        .is("accepted_at", null);
      if (error) throw error;
      return (data ?? []).map((invite) => ({
        id: invite.id,
        storeId: invite.store_id,
        email: invite.email,
        role: invite.role as "manager" | "staff",
        invitedBy: invite.invited_by,
        createdAt: invite.created_at,
        acceptedAt: invite.accepted_at,
        acceptedBy: invite.accepted_by,
      })) as Array<{ id: string; storeId: string; email: string; role: "manager" | "staff"; invitedBy: string; createdAt: string; acceptedAt: string | null; acceptedBy: string | null }>;
    },

    /** Cancel a pending invite */
    async cancelTeamInvite(storeId: string, inviteId: string): Promise<void> {
      const { error } = await getSupabase()
        .from("team_invites")
        .update({ accepted_at: new Date(0) })
        .eq("id", inviteId);
      if (error) throw error;
    },

    watchMembers(storeId: string, onData: (members: Member[]) => void, onError: (err: Error) => void) {
      let latestMembers: Member[] = [];
      const supabase = getSupabase();
      let active = true;
      const load = async () => {
        const { data, error } = await supabase.from("store_members").select("user_id, role, added_by, created_at").eq("store_id", storeId);
        if (error) {
          if (active) onError(new Error(error.message));
          return;
        }
        const members = ((data ?? []) as Array<{user_id:string;role:string;added_by?:string;created_at?:string}>).map((m) => ({
          id: m.user_id,
          uid: m.user_id,
          role: m.role,
          addedBy: m.added_by ?? "",
          createdAt: m.created_at ?? "",
          schemaVersion: 4 as const,
          updatedAt: m.created_at ?? "",
        })) as Member[];
        latestMembers = members.sort((a,b)=>a.role.localeCompare(b.role));
        if (active) onData(latestMembers);
      };
      void load();
      const timer = window.setInterval(()=>void load(), 30000);
      const offLocal = local.watchMembers(storeId, (list) => {
        if (latestMembers.length > 0) onData(latestMembers);
        else onData(list);
      }, onError);
      return () => {
        active = false;
        window.clearInterval(timer);
        offLocal();
      };
    },

    async savePlanogram(storeId: string, plan: any) {
      try {
        await savePlanogramToSupabase(storeId, plan);
      } catch (caught: any) {
        onProblem(problemLine(caught));
      }
    },
  };
}
