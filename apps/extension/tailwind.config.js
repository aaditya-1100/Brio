/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./sidepanel.html", "./editor.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#08090A",
        foreground: "#F7F8F8",
        card: "#0F1011",
        secondary: "#18191C",
        muted: {
          DEFAULT: "#18191C",
          foreground: "#8A8F98",
        },
        accent: {
          DEFAULT: "#5E6AD2",
          foreground: "#FFFFFF",
        },
        destructive: {
          DEFAULT: "#E5484D",
          foreground: "#FFFFFF",
        },
        border: "rgba(255, 255, 255, 0.08)",
        ring: "#5E6AD2",
      },
    },
  },
  plugins: [],
};
