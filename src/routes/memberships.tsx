import { createFileRoute } from "@tanstack/react-router";
import { Memberships } from "@/components/gymcare/management";
export const Route = createFileRoute("/memberships")({
  head: () => ({
    meta: [
      { title: "Memberships · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym memberships in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Memberships" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Memberships,
});
