const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      // Next's default Server Action body limit is 1MB — too small for a
      // real e-ticket/passport scan upload via `uploadDocument`.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
