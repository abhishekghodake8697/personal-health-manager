import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  distDir: 'out',
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_GITHUB_REPO:
      process.env.NEXT_PUBLIC_GITHUB_REPO ?? process.env.GITHUB_REPO ?? '',
    NEXT_PUBLIC_GITHUB_TOKEN:
      process.env.NEXT_PUBLIC_GITHUB_TOKEN ?? process.env.GITHUB_TOKEN ?? '',
    NEXT_PUBLIC_GITHUB_BRANCH:
      process.env.NEXT_PUBLIC_GITHUB_BRANCH ?? process.env.GITHUB_BRANCH ?? 'main',
  },
};

export default nextConfig;
