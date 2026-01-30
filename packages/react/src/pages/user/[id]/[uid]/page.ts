import { defineConfig } from "@/router";

export default defineConfig({
  loader: ({ params }) => {
    return { params };
  },
});
