import coffee from "coffee-shop-cto/lint";
export default [...coffee.configs.recommended, { languageOptions: { parserOptions: { projectService: false, project: "./tsconfig.json", tsconfigRootDir: import.meta.dirname } } }];
