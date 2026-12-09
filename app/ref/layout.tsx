import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your puzzle · CraftedByK",
  description: "The picture of a CraftedByK puzzle, from the QR code on its back.",
  robots: { index: false, follow: false },
};

export default function RefLayout({ children }: { children: React.ReactNode }) {
  return children;
}
