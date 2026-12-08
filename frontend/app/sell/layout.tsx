import type { Metadata } from "next";
import type { ReactNode } from "react";

import { WorkspaceShell } from "@/components/WorkspaceShell";

export const metadata: Metadata = {
  title: "Your craft",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <WorkspaceShell mode="seller">{children}</WorkspaceShell>;
}
