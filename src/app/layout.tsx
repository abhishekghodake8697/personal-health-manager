import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: 'Weight & Calorie Tracker',
  description: 'Personal single-user adaptive weight, calorie, and step tracker.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#08070a',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="relative min-h-screen font-sans text-white antialiased selection:bg-[#b91c1c]/40">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#08070a]"
        >
          <div className="absolute -top-28 -left-24 h-[440px] w-[440px] rounded-full bg-[#991b1b]/50 blur-[110px]" />
          <div className="absolute -top-16 -right-20 h-[360px] w-[360px] rounded-full bg-[#b91c1c]/35 blur-[105px]" />
          <div className="absolute top-[34%] left-1/2 h-[340px] w-[380px] -translate-x-1/2 rounded-full bg-[#7f1d1d]/30 blur-[120px]" />
          <div className="absolute -bottom-24 left-1/2 h-[260px] w-[380px] -translate-x-1/2 rounded-full bg-[#991b1b]/28 blur-[100px]" />
        </div>
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
