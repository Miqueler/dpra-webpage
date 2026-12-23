import nextConfig from "eslint-config-next";

const eslintConfig = [{ ignores: [".open-next/**", ".wrangler/**"] }, ...nextConfig];

export default eslintConfig;
