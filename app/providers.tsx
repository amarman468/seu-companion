"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "@/components/ThemeProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { FloatingAIWidget } from "@/components/FloatingAIWidget";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider>
        {children}
        <CommandPalette />
        <FloatingAIWidget />
      </ThemeProvider>
    </SessionProvider>
  );
}
