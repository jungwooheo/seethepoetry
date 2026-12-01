import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "시선(詩線) - 하나의 작품, 수많은 해석",
  description: "중·고등학생과 국어 교사가 함께 사용하는 현대시 문학 감상 플랫폼",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full">
      <head>
        {/* Tailwind CSS v4 Play CDN */}
        <Script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4" strategy="beforeInteractive" />
        {/* Google Fonts */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@300;400;500;600;700&family=Noto+Sans+KR:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        {/* Tailwind 커스텀 테마: 베이지 & 아이보리 기반 에디토리얼 테마 */}
        <style
          type="text/tailwindcss"
          dangerouslySetInnerHTML={{
            __html: `
              @theme {
                --color-ivory: #faf7f2;
                --color-ivory-light: #fdfbf7;
                --color-ivory-dark: #f0ebe1;
                --color-beige: #e6ded1;
                --color-beige-dark: #d5c8b5;
                --color-warm-brown: #4a3f35;
                --color-warm-dark: #2c251e;
                --color-accent-brown: #8c6d46;
                --color-accent-terracotta: #a65b40;
                --color-accent-sage: #6e7f6e;
              }
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#faf7f2] text-[#2c251e]">{children}</body>
    </html>
  );
}
