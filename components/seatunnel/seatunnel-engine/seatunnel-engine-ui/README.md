# seatunnel-engine-ui

## Development Environment Dependencies

- Node.js 24.18.1 and npm 11.16.0, matching the Maven build

- modify `VITE_APP_API_SERVICE` and `VITE_APP_API_BASE` in `.env.development`
- quick start

```sh
npm ci
npm run dev
```

## Project Setup

```sh
npm ci
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest]

```sh
npm run test:unit
```

### Run End-to-End Tests with [Cypress]

The Cypress specs, including the worker resource fixtures, are manual/optional
checks. The `seatunnel-ui` job in `.github/workflows/backend.yml` runs lint, unit
tests and the build, but does not run Cypress. These REST-contract fixtures do
not validate a deployed cluster.

```sh
npm run test:e2e:dev
```

This runs the end-to-end tests against the Vite development server.
It is much faster than the production build.

But it's still recommended to test the production build with `test:e2e` before deploying (e.g. in CI environments):

```sh
npm run build
npm run test:e2e
```

### Lint with [ESLint]

```sh
npm run lint
```
