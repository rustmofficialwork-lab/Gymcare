import { createFileRoute } from "@tanstack/react-router";
import { ResetPasswordPage } from "@/components/gymcare/auth";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset Password · GymCare AI" },
      { name: "description", content: "Set a new password for your GymCare AI account." },
    ],
  }),
  component: ResetPasswordPage,
});
