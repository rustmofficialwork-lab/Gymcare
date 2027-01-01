import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("App routing", () => {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

  it.each([
    "/",
    "/members",
    "/memberships",
    "/attendance",
    "/automations",
    "/trainers",
    "/inventory",
    "/reports",
    "/activity",
    "/settings",
    "/auth",
    "/reset-password",
  ])("matches a valid route for %s", (pathname) => {
    const matches = router.matchRoutes(pathname);
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
