import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { getImageStorageUrl } from "./src/shared/_utils/product-image.utils";

const imageStorageUrl = getImageStorageUrl();

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Only our own bucket of product pictures, and nothing while it isn't set up
    remotePatterns: imageStorageUrl ? [new URL(`${imageStorageUrl}**`)] : [],
    maximumRedirects: 0,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
