# Node License Summary

**Project:** Web CMS (Next.js Frontend)  
**Generated:** 2026-03-27  
**Command:** `npx license-checker --summary`

## Status

⚠️ **license-checker not available**

The `license-checker` package needs to be installed to generate this report. The command timed out during execution due to the need to download and install the package.

## Installation Instructions

To generate the Node.js license summary, install `license-checker`:

```bash
cd frontend
npm install -g license-checker
# or
npm install --save-dev license-checker
```

Then run:

```bash
npx license-checker --summary
```

## Alternative Approaches

### Option 1: Use npm-license-crawler
```bash
npm install -g npm-license-crawler
npm-license-crawler --summary
```

### Option 2: Use license-checker-webpack-plugin
Add to your build process for automated license checking.

### Option 3: Manual Package.json Review
Review the `package.json` and `package-lock.json` files for dependency licenses.

## Known License Information (from package.json)

Based on the direct dependencies:

| Package | Version | Typical License |
|---------|---------|-----------------|
| next | 16.1.6 | MIT |
| react | 19.2.4 | MIT |
| react-dom | 19.2.4 | MIT |
| recharts | 3.8.0 | MIT |
| typescript | 5.9.3 | Apache-2.0 |
| eslint | 9.39.4 | MIT |
| vitest | 3.2.4 | MIT |
| jsdom | 26.1.0 | MIT |
| @testing-library/* | various | MIT |

## Recommended Action

Install `license-checker` to generate a comprehensive license report:

```bash
cd frontend
npm install --save-dev license-checker
npx license-checker --summary --onlyDirect
```

Or for a full report including all transitive dependencies:

```bash
npx license-checker --json > licenses.json
```
