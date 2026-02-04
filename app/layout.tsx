import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperBanana – Method to Diagram",
  description: "Paper-to-Visual Generation via Multi-Agent Planning, Styling, and Critique",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
