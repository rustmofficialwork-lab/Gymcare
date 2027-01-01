import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_PLANS, DEFAULT_TRAINERS, seed, type DemoGymId, type Workspace } from "./gymcare";
import type { Json } from "@/integrations/supabase/types";

export type DemoWorkspaceRow = {
  gym: DemoGymId;
  revision: number;
  state: Workspace;
  offlineFallback?: boolean;
};

function isDemoGymId(value: string): value is DemoGymId {
  return value === "apex" || value === "forge";
}

function hydrateWorkspace(raw: Workspace, gym: DemoGymId): Workspace {
  return {
    ...raw,
    timezone: raw.timezone ?? "Asia/Kolkata",
    plans: raw.plans && raw.plans.length > 0 ? raw.plans : DEFAULT_PLANS(gym),
    trainers: raw.trainers && raw.trainers.length > 0 ? raw.trainers : DEFAULT_TRAINERS(gym),
    invitations: raw.invitations ?? [],
    members: raw.members.map((m) => ({
      ...m,
      isActive: m.isActive !== false,
    })),
    rules: raw.rules.map((r) => ({
      ...r,
      scheduleLabel: r.scheduleLabel ?? "Daily at 09:00 IST (preview only)",
    })),
  };
}

function decode(payload: Json, gym: DemoGymId): Workspace {
  if (
    payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    Array.isArray(payload["members"]) &&
    Array.isArray(payload["attendance"]) &&
    Array.isArray(payload["rules"]) &&
    Array.isArray(payload["activity"])
  ) {
    return hydrateWorkspace(payload as unknown as Workspace, gym);
  }
  return seed(gym);
}

export function fallbackDemoWorkspaces(): DemoWorkspaceRow[] {
  return [
    { gym: "apex", revision: 0, state: seed("apex"), offlineFallback: true },
    { gym: "forge", revision: 0, state: seed("forge"), offlineFallback: true },
  ];
}

function isSupabaseConfigured(): boolean {
  const url =
    import.meta.env["VITE_SUPABASE_URL"] ||
    (typeof process !== "undefined" ? process.env["SUPABASE_URL"] : undefined);
  const key =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    (typeof process !== "undefined" ? process.env["SUPABASE_PUBLISHABLE_KEY"] : undefined);
  return Boolean(url && key && !String(url).includes("your-project-ref"));
}

export const workspaceOptions = queryOptions({
  queryKey: ["demo-workspaces"],
  queryFn: async (): Promise<DemoWorkspaceRow[]> => {
    if (!isSupabaseConfigured()) {
      return fallbackDemoWorkspaces();
    }
    try {
      const { data, error } = await supabase.from("demo_workspaces").select("*").order("gym_id");

      if (error || !data || data.length === 0) {
        return fallbackDemoWorkspaces();
      }

      return data
        .filter((row) => isDemoGymId(row.gym_id))
        .map((row) => {
          const gym = row.gym_id as DemoGymId;
          return {
            gym,
            revision: row.revision,
            state: decode(row.payload, gym),
            offlineFallback: false,
          };
        });
    } catch {
      return fallbackDemoWorkspaces();
    }
  },
});

export async function saveWorkspace(
  gym: DemoGymId,
  state: Workspace,
  revision: number,
  offlineFallback = false,
): Promise<number> {
  if (offlineFallback) {
    return revision + 1;
  }
  const { data, error } = await supabase
    .from("demo_workspaces")
    .update({
      payload: JSON.parse(JSON.stringify(state)) as Exclude<Json, null>,
      revision: revision + 1,
    })
    .eq("gym_id", gym)
    .eq("revision", revision)
    .select("revision")
    .single();

  if (error || !data) {
    throw new Error(
      "Your changes were not saved. Someone may have updated this demo. Refresh and try again.",
    );
  }
  return data.revision;
}
