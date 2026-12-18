import type { Metadata } from "next";
import "@/app/globals.css";
import { Cormorant_Garamond } from "next/font/google";

const vintageFont = Cormorant_Garamond({
  variable: "--font-vintage",
  subsets: ["latin"],
});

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
    <html lang="id" className={vintageFont.variable}>
      <body
        className="antialiased"
        style={{
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        {children}
      </body>
    </html>
  );
}