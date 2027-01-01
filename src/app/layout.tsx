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
  themeColor: '#060911',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="relative min-h-screen font-sans text-white antialiased">
        <div
          aria-hidden="true"
          style={{ backgroundColor: 'var(--bg-base)' }}
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-300"
        >
          <div
            style={{ backgroundColor: 'var(--ambient-1)' }}
            className="absolute -top-28 -left-24 h-[440px] w-[440px] rounded-full blur-[110px] transition-colors duration-300"
          />
          <div
            style={{ backgroundColor: 'var(--ambient-2)' }}
            className="absolute -top-16 -right-20 h-[360px] w-[360px] rounded-full blur-[105px] transition-colors duration-300"
          />
          <div
            style={{ backgroundColor: 'var(--ambient-3)' }}
            className="absolute top-[34%] left-1/2 h-[340px] w-[380px] -translate-x-1/2 rounded-full blur-[120px] transition-colors duration-300"
          />
          <div
            style={{ backgroundColor: 'var(--ambient-4)' }}
            className="absolute -bottom-24 left-1/2 h-[260px] w-[380px] -translate-x-1/2 rounded-full blur-[100px] transition-colors duration-300"
          />
        </div>
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
