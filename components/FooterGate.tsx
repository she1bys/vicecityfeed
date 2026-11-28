"use client";

import type { ReactNode } from "react";
import { useSitePath } from "@/lib/use-site-path";
import { hidesFooter } from "@/lib/sections";

/** Hides the site footer on app-like areas (Social, Notifications, Messages, Album). */
export function FooterGate({ children }: { children: ReactNode }) {
  const pathname = useSitePath();
  return hidesFooter(pathname) ? null : <>{children}</>;
}
