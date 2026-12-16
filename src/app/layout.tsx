import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SmartRead — Citation & Synthesis Tool",
  description:
    "SmartRead membantu memahami dokumen dengan narasi bersitasi. Satu wadah terpadu untuk upload, tanya, dan sintesis kutipan bergaya /human atau /natural.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={jetbrainsMono.variable}>
      <body className="antialiased selection:bg-[#73D9C2]/30 selection:text-[#E5FFF5]">
        {children}
      </body>
    </html>
  );
}
