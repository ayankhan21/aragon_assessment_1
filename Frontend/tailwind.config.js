export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
          700: "#c2410c",
          800: "#9a3412",
          900: "#7c2d12",
        },
      },
      boxShadow: {
        soft: "0 24px 80px rgba(15, 23, 42, 0.12)",
        glow: "0 0 0 1px rgba(249, 115, 22, 0.06), 0 20px 60px rgba(249, 115, 22, 0.12)",
      },
      backgroundImage: {
        "soft-gradient":
          "radial-gradient(circle at top, rgba(251, 146, 60, 0.15), transparent 40%), radial-gradient(circle at bottom right, rgba(34, 197, 94, 0.08), transparent 25%)",
      },
    },
  },
  plugins: [],
};
