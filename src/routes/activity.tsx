import { createFileRoute } from "@tanstack/react-router";
import { ActivityLog } from "@/components/gymcare/management";
export const Route = createFileRoute("/activity")({
  head: () => ({
    meta: [
      { title: "Activity · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym activity in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Activity" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ActivityLog,
});
