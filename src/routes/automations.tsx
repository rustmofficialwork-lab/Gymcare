import { createFileRoute } from "@tanstack/react-router";
import { Automations } from "@/components/gymcare/management";
export const Route = createFileRoute("/automations")({
  head: () => ({
    meta: [
      { title: "Automations · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym automations in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Automations" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Automations,
});
