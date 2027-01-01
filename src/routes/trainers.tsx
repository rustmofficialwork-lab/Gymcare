import { createFileRoute } from "@tanstack/react-router";
import { Trainers } from "@/components/gymcare/management";
export const Route = createFileRoute("/trainers")({
  head: () => ({
    meta: [
      { title: "Trainers · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym trainers in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Trainers" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Trainers,
});
