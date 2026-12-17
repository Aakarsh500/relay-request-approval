import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
export const metadata: Metadata = {
  title: "Relay — Requests",
  description: "Create requests and manage approvals in one workspace.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider
          defaultTheme="light"
          attribute="class"
          disableTransitionOnChange
        >
          {children}
          <Toaster
            richColors
            closeButton
            position="top-center"
            duration={2400}
            visibleToasts={1}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
