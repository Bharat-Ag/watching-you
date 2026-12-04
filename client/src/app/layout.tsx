import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Watching You — share code simply",
  description: "Watching You makes it easy to write and share code snippets.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
