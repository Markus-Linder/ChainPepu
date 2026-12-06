import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#121217",
        night: "#0b0b10",
        paper: "#f6f4f0",
        line: "#e7e3dc",
        muted: "#646470",
        signal: { DEFAULT: "#ff5c35", 2: "#ffb340" },
        violet: "#7a5cff",
      },
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
