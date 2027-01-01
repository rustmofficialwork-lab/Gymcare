import { createFileRoute } from "@tanstack/react-router";
import { Attendance } from "@/components/gymcare/management";
export const Route = createFileRoute("/attendance")({
  head: () => ({
    meta: [
      { title: "Attendance · GymCare AI" },
      {
        name: "description",
        content: "Manage your gym attendance in the GymCare AI fictional demo workspace.",
      },
      { property: "og:title", content: "GymCare AI · Attendance" },
      { property: "og:description", content: "A healthier gym, together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Attendance,
});
