import { Suspense } from "react";
import type { Metadata } from "next";
import { SessionProvider } from "@/lib/session";
import { AppShell } from "@/components/AppShell";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Code Vault",
  description: "Everything I learned in the course: the code, and the prompts that produced it.",
};

// The root layout stays mounted across page changes, and so does AppShell with the Knowledge Panel.
// AppShell reads the URL (usePathname), so Next 16 needs it inside <Suspense> to prerender the page shell.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // suppressHydrationWarning: the theme script below may add data-theme to <html> before React loads.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies a saved light/dark choice before the first paint, so the page never flashes the wrong theme. */}
        <script>{THEME_BOOT_SCRIPT}</script>
      </head>
      <body>
        <SessionProvider>
          <Suspense fallback={<div className="splash">Loading Code Vault…</div>}>
            <AppShell>{children}</AppShell>
          </Suspense>
        </SessionProvider>
      </body>
    </html>
  );
}
