import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "LogicPay — Automate Your Mobile Money. At Scale.",
  description:
    "LogicPay is a B2B SaaS payment gateway platform for Bangladeshi businesses. Connect your Android device, sync bKash and Nagad transactions in real-time, and verify payments via REST API. Zero manual approvals.",
  keywords: [
    "LogicPay",
    "bKash",
    "Nagad",
    "Payment Gateway",
    "Bangladesh",
    "Mobile Money",
    "Transaction Verification",
    "Fraud Prevention",
    "B2B SaaS",
  ],
  authors: [{ name: "LogicPay" }],
  icons: {
    icon: "/logicpay-logo.png",
  },
};

// Inline script — runs before hydration to apply the saved theme class,
// preventing a flash of the wrong theme on page load.
const themeInitScript = `(function(){try{var t=localStorage.getItem('gw-theme')||'dark';var d=document.documentElement;d.classList.remove('dark','light');d.classList.add(t);d.style.colorScheme=t;}catch(e){document.documentElement.classList.add('dark');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground min-h-screen`}
      >
        {children}
        <Toaster />
        <SonnerToaster
          theme="system"
          position="bottom-right"
          richColors
          closeButton
        />
      </body>
    </html>
  );
}
