import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172A3A",
        teal: {
          50: "#effafa",
          100: "#d8f3f1",
          500: "#168a88",
          600: "#0f7475",
          700: "#105d60",
        },
      },
      boxShadow: {
        card: "0 12px 32px rgba(23, 42, 58, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
