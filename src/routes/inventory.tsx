import { createFileRoute } from "@tanstack/react-router";
import { Inventory } from "@/components/gymcare/inventory";

export const Route = createFileRoute("/inventory")({
  head: () => ({
    meta: [
      { title: "Inventory · GymCare AI" },
      { name: "description", content: "Manage gym equipment, maintenance, and consumables." },
    ],
  }),
  component: Inventory,
});
