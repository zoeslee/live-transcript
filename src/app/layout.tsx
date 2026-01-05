import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Transcript",
  description: "Real-time audio recording and transcription",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
