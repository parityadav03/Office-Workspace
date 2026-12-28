const nextConfig = {
  devIndicators: false,
  // Shared files can have 25 MB. When Next.js passes requests on, it cuts them off after 10 MB by default, and after 30
  // seconds without an answer. Saving a large file in the cloud can take longer.
  experimental: { proxyClientMaxBodySize: '26mb', proxyTimeout: 10 * 60 * 1000 },
  async rewrites() {
    return [{ source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' }];
  },
};

export default nextConfig;
