/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font-inter)", "system-ui", "sans-serif"] },
      colors: {
        navy: { DEFAULT: "#0a0b14", light: "#12141f" },
        electric: "#00f2ff",
        silver: "#b8b8b8",
      },
      boxShadow: {
        glow: "0 0 40px -10px rgba(0, 242, 255, 0.35)",
        "glow-silver": "0 0 30px -8px rgba(184, 184, 184, 0.25)",
      },
      backdropBlur: { xs: "2px" },
    },
  },
  plugins: [],
};
