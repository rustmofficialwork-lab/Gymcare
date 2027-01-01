import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "@/components/gymcare/management";
export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym settings in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Settings" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Settings,
});
