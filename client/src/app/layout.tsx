import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeShare — share code simply",
  description: "A calm, simple place to write and share code snippets.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
