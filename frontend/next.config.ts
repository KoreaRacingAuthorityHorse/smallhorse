import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  // 브라우저는 같은 출처(/api/*)로 요청하고, Next 서버가 Spring 백엔드로 전달한다 (CORS·쿠키 문제 없음).
  // 백엔드 주소가 다르면 환경변수 API_URL 로 바꾼다. 예) API_URL=http://localhost:8081
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:8080"}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        // CSS Modules(*.module.css)는 Next 기본 처리에 맡겨야 클래스명이 생성된다
        condition: { not: { path: "*.module.css" } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
