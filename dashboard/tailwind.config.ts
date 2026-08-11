import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        ink: {
          DEFAULT: "#1c1a17",
          soft: "#3d3a34",
          mute: "#73706a",
          faint: "#9c9890",
        },
        paper: {
          DEFAULT: "#f6f3ec",
          raised: "#fbf9f4",
          sunk: "#efebe1",
        },
        line: {
          DEFAULT: "#e0dccf",
          strong: "#cfc9b8",
        },
        accent: {
          DEFAULT: "#b1411f",
          soft: "#d9764f",
          wash: "#f4e2d8",
        },
        signal: {
          respond: "#b1411f",
          action: "#9a6a12",
          waiting: "#3f6b6b",
          fyi: "#6b6f73",
          unsorted: "#7a5aa3",
          junk: "#9c9890",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(28,26,23,0.04), 0 6px 20px -12px rgba(28,26,23,0.18)",
        lift: "0 2px 4px rgba(28,26,23,0.06), 0 14px 36px -16px rgba(28,26,23,0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
