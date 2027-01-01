import { createFileRoute } from "@tanstack/react-router";
import { Members } from "@/components/gymcare/members";
export const Route = createFileRoute("/members")({
  validateSearch: (s: Record<string, unknown>): { q?: string; status?: string } => ({
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
    ...(typeof s["status"] === "string" ? { status: s["status"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Members · GymCare AI" },
      {
        name: "description",
        content: "Manage gym members, plans, QR cards, and contact consent in GymCare AI.",
      },
      { property: "og:title", content: "GymCare AI · Members" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Members,
});
