import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  { ignores: ["dist", "dist-demo", "dist-artifact", "event/dist", "data", "node_modules", "public/sw.js"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: [".claude/**/*.mjs", "scripts/**/*.mjs", "server/**/*.ts"], languageOptions: { globals: globals.node } },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
);
