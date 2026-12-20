# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## Separate portal builds

The development server (`npm run dev`) continues to serve the combined admin, voter and auditor
application at `http://localhost:3000`.

Build the production portals separately:

```sh
npm run build:admin
npm run build:voter
```

The Admin build is written to `dist-admin`; the Voter build is written to `dist-voter`. For Render,
create one Static Site per build, use this directory as the root, run `npm ci && npm run build:admin`
or `npm ci && npm run build:voter`, and set the matching output directory as the publish directory.
Set `VITE_API_BASE_URL` to the same deployed Flask API URL in both services. Set
`VITE_ADMIN_PORTAL_URL` and `VITE_VOTER_PORTAL_URL` to the public URLs for cross-portal navigation.
These `VITE_` variables are embedded at build time and must contain public URLs, never secrets.

Configure each Static Site to rewrite `/*` to `/index.html` so direct routes and browser refreshes
continue to work with React Router.

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
