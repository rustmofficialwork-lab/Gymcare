import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { GymStatus, Role } from "./gymcare";

export type UserProfile = {
  id: string;
  email: string | null;
  fullName: string;
  phone: string | null;
};

export type UserGymRole = {
  id: string;
  gymId: string | null;
  role: Role;
  gymName?: string;
  gymStatus?: GymStatus;
};

export type GymSummary = {
  id: string;
  name: string;
  timezone: string;
  status: GymStatus;
  phone: string | null;
  address: string | null;
  createdAt: string;
};

type AuthState = {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  roles: UserGymRole[];
  isSuperAdmin: boolean;
  activeGymId: string | null;
  activeGymStatus: GymStatus | null;
  activeRole: Role | null;
  emailVerified: boolean;
  demoMode: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  setActiveGymId: (gymId: string) => void;
  refreshAuthContext: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ ok: boolean; signedIn?: boolean; message?: string; error?: string }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  registerGym: (input: {
    name: string;
    timezone: string;
    phone?: string;
    address?: string;
  }) => Promise<{ ok: boolean; gym?: GymSummary; error?: string }>;
  bootstrapSuperAdmin: (secret: string) => Promise<{ ok: boolean; error?: string }>;
  listAllGyms: () => Promise<GymSummary[]>;
  updateGymStatus: (gymId: string, status: GymStatus) => Promise<{ ok: boolean; error?: string }>;
};

const AuthContext = createContext<AuthState | null>(null);

function isSupabaseConfigured(): boolean {
  const url = import.meta.env["VITE_SUPABASE_URL"];
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  return Boolean(url && key && !String(url).includes("your-project-ref"));
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider is missing from the component tree.");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState(configured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<UserGymRole[]>([]);
  const [activeGymId, setActiveGymIdState] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(!configured);

  const loadUserContext = useCallback(async (user: User) => {
    try {
      const [{ data: profileRow }, { data: roleRows }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("id, gym_id, role").eq("user_id", user.id),
      ]);

      setProfile(
        profileRow
          ? {
              id: profileRow.id,
              email: profileRow.email,
              fullName: profileRow.full_name || user.email?.split("@")[0] || "User",
              phone: profileRow.phone,
            }
          : {
              id: user.id,
              email: user.email ?? null,
              fullName:
                (typeof user.user_metadata?.["full_name"] === "string"
                  ? user.user_metadata["full_name"]
                  : user.email?.split("@")[0]) || "User",
              phone: null,
            },
      );

      const gymIds = Array.from(
        new Set((roleRows ?? []).map((r) => r.gym_id).filter((id): id is string => Boolean(id))),
      );

      let gymMap = new Map<string, { name: string; status: GymStatus }>();
      if (gymIds.length > 0) {
        const { data: gymRows } = await supabase
          .from("gyms")
          .select("id, name, status")
          .in("id", gymIds);
        if (gymRows) {
          gymMap = new Map(
            gymRows.map((g) => [g.id, { name: g.name, status: g.status as GymStatus }]),
          );
        }
      }

      const mappedRoles: UserGymRole[] = (roleRows ?? []).map((r) => {
        const info = r.gym_id ? gymMap.get(r.gym_id) : undefined;
        return {
          id: r.id,
          gymId: r.gym_id,
          role: r.role as Role,
          ...(info ? { gymName: info.name, gymStatus: info.status } : {}),
        };
      });

      setRoles(mappedRoles);
      const firstGymRole = mappedRoles.find((r) => r.gymId);
      setActiveGymIdState((prev) => prev ?? firstGymRole?.gymId ?? null);
    } catch {
      setProfile({
        id: user.id,
        email: user.email ?? null,
        fullName: user.email?.split("@")[0] || "User",
        phone: null,
      });
      setRoles([]);
    }
  }, []);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        if (data.session?.user) {
          setDemoMode(false);
          await loadUserContext(data.session.user);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        setDemoMode(false);
        await loadUserContext(nextSession.user);
      } else {
        setProfile(null);
        setRoles([]);
        setActiveGymIdState(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [configured, loadUserContext]);

  const user = session?.user ?? null;
  const isSuperAdmin = roles.some((r) => r.role === "super_admin");
  const activeGymRole = roles.find((r) => r.gymId === activeGymId);
  const activeRole: Role | null = isSuperAdmin
    ? "super_admin"
    : (activeGymRole?.role ?? roles[0]?.role ?? null);
  const activeGymStatus: GymStatus | null = activeGymRole?.gymStatus ?? null;
  const emailVerified = Boolean(user?.email_confirmed_at);

  const refreshAuthContext = useCallback(async () => {
    if (session?.user) {
      await loadUserContext(session.user);
    }
  }, [session?.user, loadUserContext]);

  const signIn = async (email: string, password: string) => {
    if (!configured) {
      return { ok: false, error: "Supabase environment variables are not configured." };
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, error: error.message };
    setDemoMode(false);
    return { ok: true };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    if (!configured) {
      return { ok: false, error: "Supabase environment variables are not configured." };
    }
    const redirectTo = typeof window !== "undefined" ? `${window.location.origin}/auth` : undefined;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        ...(redirectTo ? { emailRedirectTo: redirectTo } : {}),
      },
    });
    if (error) return { ok: false, error: error.message };
    if (data.session) {
      setDemoMode(false);
      return { ok: true, signedIn: true, message: "Account created and signed in." };
    }
    return {
      ok: true,
      signedIn: false,
      message: "Account created. Please check your email to verify your address before signing in.",
    };
  };

  const signOut = async () => {
    if (configured && session) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
    setRoles([]);
    setActiveGymIdState(null);
    setDemoMode(true);
  };

  const requestPasswordReset = async (email: string) => {
    if (!configured) {
      return { ok: false, error: "Supabase environment variables are not configured." };
    }
    const redirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      redirectTo ? { redirectTo } : undefined,
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const updatePassword = async (password: string) => {
    if (!configured) {
      return { ok: false, error: "Supabase environment variables are not configured." };
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const resendVerificationEmail = async (email: string) => {
    if (!configured) {
      return { ok: false, error: "Supabase environment variables are not configured." };
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const registerGym = async (input: {
    name: string;
    timezone: string;
    phone?: string;
    address?: string;
  }) => {
    if (!configured || !session) {
      return { ok: false, error: "Sign in first to register a gym." };
    }
    const { data, error } = await supabase.rpc("register_gym", {
      p_name: input.name.trim(),
      p_timezone: input.timezone || "UTC",
      p_phone: input.phone?.trim() || null,
      p_address: input.address?.trim() || null,
    });
    if (error || !data) {
      return { ok: false, error: error?.message ?? "Could not register gym." };
    }
    await loadUserContext(session.user);
    setActiveGymIdState(data.id);
    return {
      ok: true,
      gym: {
        id: data.id,
        name: data.name,
        timezone: data.timezone,
        status: data.status as GymStatus,
        phone: data.phone,
        address: data.address,
        createdAt: data.created_at,
      },
    };
  };

  const bootstrapSuperAdmin = async (secret: string) => {
    if (!configured || !session) {
      return { ok: false, error: "Sign in first to run one-time admin bootstrap." };
    }
    const { error } = await supabase.rpc("bootstrap_first_super_admin", {
      p_bootstrap_secret: secret,
    });
    if (error) return { ok: false, error: error.message };
    await loadUserContext(session.user);
    return { ok: true };
  };

  const listAllGyms = async (): Promise<GymSummary[]> => {
    if (!configured || !session) return [];
    const { data, error } = await supabase
      .from("gyms")
      .select("id, name, timezone, status, phone, address, created_at")
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data.map((g) => ({
      id: g.id,
      name: g.name,
      timezone: g.timezone,
      status: g.status as GymStatus,
      phone: g.phone,
      address: g.address,
      createdAt: g.created_at,
    }));
  };

  const updateGymStatus = async (gymId: string, status: GymStatus) => {
    if (!configured || !session) {
      return { ok: false, error: "Authentication required." };
    }
    const { error } = await supabase.rpc("approve_gym", {
      p_gym_id: gymId,
      p_status: status,
    });
    if (error) return { ok: false, error: error.message };
    await loadUserContext(session.user);
    return { ok: true };
  };

  return (
    <AuthContext.Provider
      value={{
        configured,
        loading,
        session,
        user,
        profile,
        roles,
        isSuperAdmin,
        activeGymId,
        activeGymStatus,
        activeRole,
        emailVerified,
        demoMode,
        enterDemoMode: () => setDemoMode(true),
        exitDemoMode: () => setDemoMode(false),
        setActiveGymId: (gymId) => setActiveGymIdState(gymId),
        refreshAuthContext,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        updatePassword,
        resendVerificationEmail,
        registerGym,
        bootstrapSuperAdmin,
        listAllGyms,
        updateGymStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
