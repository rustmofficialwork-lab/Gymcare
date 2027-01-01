import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/gymcare/dashboard";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview · GymCare AI" },
      {
        name: "description",
        content: "Your gym community, in focus. Fictional GymCare AI owner dashboard.",
      },
      { property: "og:title", content: "GymCare AI · Overview" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});
