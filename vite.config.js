import tailwind from "@tailwindcss/vite";
export default {
  root: "client",
  server: { fs: { allow: [".", "../node_modules"] } },
  plugins: [tailwind()],
  build: { outDir: "../dist", emptyOutDir: true },
};
