import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartRead - Asisten Baca Pintar",
  description:
    "SmartRead membantu memahami dokumen PDF dengan ringkasan terstruktur dan sitasi yang mudah ditelusuri.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased">{children}</body>
    </html>
  );
}
