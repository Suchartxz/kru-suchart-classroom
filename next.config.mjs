const basePath = process.env.NEXT_PUBLIC_PAGES_BASE;

export default {
  devIndicators: false,
  poweredByHeader: false,
  ...(basePath && { basePath, output: "export", trailingSlash: true }),
};
