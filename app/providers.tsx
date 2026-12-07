"use client";

import { SessionProvider } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { ThemeProvider, useTheme } from "@/components/ThemeProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { FloatingAIWidget } from "@/components/FloatingAIWidget";

function ThemeAwareToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} richColors position="top-right" closeButton />;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          {children}
          <CommandPalette />
          <FloatingAIWidget />
          <ThemeAwareToaster />
        </ThemeProvider>
      </MotionConfig>
    </SessionProvider>
  );
}
