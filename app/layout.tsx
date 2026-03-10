import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Federal Tax Calculator 2024",
  description: "Calculate your US federal income tax based on 2024 brackets.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
