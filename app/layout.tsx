import type { ReactNode } from "react";
import { Montserrat } from "next/font/google";
import "./globals.css";
import "./styles.css";
import { Site } from "./components/Site";

const montserrat = Montserrat({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  display: "swap",
});

export const dynamic = "force-dynamic";
export const metadata = { title: "ROSPIN" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro">
      <body className={montserrat.className}>
        <Site>{children}</Site>
      </body>
    </html>
  );
}
