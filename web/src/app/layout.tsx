import { Suspense } from "react";
import type { Metadata } from "next";
import { SessionProvider } from "@/lib/session";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Code Vault",
  description: "Everything I learned in the course: the code, and the prompts that produced it.",
};

// The root layout stays mounted across page changes, and so does AppShell with the Knowledge Panel.
// AppShell reads the URL (usePathname), so Next 16 needs it inside <Suspense> to prerender the page shell.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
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
