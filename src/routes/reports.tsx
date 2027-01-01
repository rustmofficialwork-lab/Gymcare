import { createFileRoute } from "@tanstack/react-router";
import { Reports } from "@/components/gymcare/management";
export const Route = createFileRoute("/reports")({
  head: () => ({
    meta: [
      { title: "Reports · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym reports in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Reports" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Reports,
});
