import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'standalone',
  devIndicators: false,
  // tsconfig.json is the port gate's project (the server half, strict).
  // The Next app, React included, type-checks with its own config.
  typescript: { tsconfigPath: 'tsconfig.next.json' },
}

export default nextConfig
