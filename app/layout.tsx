import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenCode AI — Code Assistant",
  description:
    "AI-powered coding assistant powered by OpenCode Zen free models. Build, debug, analyze, and learn with multiple AI models including DeepSeek, Mimo, Nemotron, and more.",
  keywords: ["AI", "coding assistant", "OpenCode", "DeepSeek", "code generation", "debugging"],
  authors: [{ name: "OpenCode AI" }],
  openGraph: {
    title: "OpenCode AI — Code Assistant",
    description: "AI-powered coding assistant with free models",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
