import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/gymcare/auth";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { invite?: string } => ({
    ...(typeof s["invite"] === "string" ? { invite: s["invite"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Sign in · GymCare AI" },
      { name: "description", content: "Sign in or register for GymCare AI." },
    ],
  }),
  component: AuthRoute,
});

function AuthRoute() {
  const { invite } = Route.useSearch();
  return <AuthPage inviteToken={invite} />;
}
