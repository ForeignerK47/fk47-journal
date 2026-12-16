import { ActionDialogs } from "@/components/action-dialog";
import { Suspense } from "react";
import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Shell } from "@/components/shell";
import { PrivacyProvider } from "@/components/privacy";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

const rethink = localFont({
  src: "../../public/fonts/RethinkSans.ttf",
  weight: "400 800",
  variable: "--font-rethink",
});
const instrument = localFont({
  src: "../../public/fonts/InstrumentSerif-Italic.ttf",
  style: "italic",
  weight: "400",
  variable: "--font-instrument",
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: "The Journal Lab",
  icons: { icon: "/journal-lab.svg" },
  description:
    "Independent open-source trading journal — MT5 sync, deep analytics, daily journaling, and AI-native reflection. Self-hosted, free forever.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${rethink.variable} ${instrument.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <TooltipProvider delayDuration={350} skipDelayDuration={150}>
          <Suspense>
            <ThemeProvider>
              <PrivacyProvider>
                <ActionDialogs>
                  <Shell>{children}</Shell>
                </ActionDialogs>
              </PrivacyProvider>
            </ThemeProvider>
          </Suspense>
        </TooltipProvider>
      </body>
    </html>
  );
}
