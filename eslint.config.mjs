import next from "eslint-config-next";

const config = [
  ...next,
  { ignores: [".next/**", "dist/**", "node_modules/**", "reference/**", "scripts/**"] },
  { rules: { "@next/next/no-img-element": "off", "@next/next/no-html-link-for-pages": "off" } },
];
export default config;
