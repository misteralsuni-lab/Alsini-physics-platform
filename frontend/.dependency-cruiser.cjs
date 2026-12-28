/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Disallow circular dependencies inside frontend/src/**.',
      from: { path: '^src/' },
      to: { circular: true },
    },
    {
      name: 'pure-lib-no-react-or-ui',
      severity: 'error',
      comment:
        'Non-hook files under src/lib/** must stay pure Node-testable JS (no React, Three.js, components, pages, or App.jsx).',
      from: {
        path: '^src/lib/',
        pathNot: ['\\.test\\.[jt]sx?$', '^src/lib/use[A-Z].*\\.js$'],
      },
      to: {
        path: '(^node_modules/(react|react-dom|three)(/|$)|^src/(components|pages|App\\.jsx))',
      },
    },
    {
      name: 'lib-no-ui-or-three',
      severity: 'error',
      comment: 'No file under src/lib/** (including hooks) may import UI layers or Three.js.',
      from: { path: '^src/lib/', pathNot: '\\.test\\.[jt]sx?$' },
      to: { path: '(^node_modules/three(/|$)|^src/(components|pages|App\\.jsx))' },
    },
    {
      name: 'no-three-outside-3d-labs',
      severity: 'error',
      comment:
        'Three.js may only be imported inside dedicated lazy-loaded 3D lab components (protects 0 KB Three.js in main bundles).',
      from: {
        path: '^src/',
        pathNot: ['^src/components/practical/RampBench3D'],
      },
      to: {
        path: '^node_modules/three(/|$)',
      },
    },
    {
      name: 'no-dev-imports-in-prod',
      severity: 'error',
      comment:
        'Production modules outside dev/ must not import from dev/ folders (only App.jsx DEV-gated lazy routes may).',
      from: {
        path: '^src/',
        pathNot: ['^src/App\\.jsx$', '^src/(pages|components)/dev/', '\\.test\\.[jt]sx?$'],
      },
      to: { path: '^src/(pages|components)/dev/' },
    },
    {
      name: 'components-no-pages-imports',
      severity: 'error',
      comment: 'src/components/** must not import upward from src/pages/** or src/App.jsx.',
      from: { path: '^src/components/' },
      to: { path: '^src/(pages/|App\\.jsx$)' },
    },
    {
      name: 'no-test-imports-in-prod',
      severity: 'error',
      comment: 'Production source files must never import unit or E2E test files.',
      from: { path: '^src/', pathNot: '\\.test\\.[jt]sx?$' },
      to: { path: '\\.test\\.[jt]sx?$' },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    exclude: {
      path: ['\\.test\\.[jt]sx?$'],
    },
    enhancedResolveOptions: {
      extensions: ['.js', '.jsx', '.mjs', '.cjs', '.json'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
