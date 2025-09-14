# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0-alpha.1] - 2025-09-14

### Added
- Alpha release preparation: docs, packaging, and CI
- GitHub Actions workflow at `.github/workflows/ci.yml` (Node 18, 20; build + test)
- Centralized test-env detection `src/lib/utils/env.ts`
- Strengthened typings for `miio` via `MiioDevice` interface in `src/lib/protocol/miio.ts`

### Changed
- Refactored `src/lib/device.ts` to use `isTestEnv()` for timers and reconnection handling
- Jest config cleanup: removed deprecated `globals['ts-jest']`; diagnostics moved under `transform`
- `tsconfig.json` aligned to project layout (`rootDir: ./src`)
- `package.json`: moved `homebridge` to peerDependencies, updated repo URLs to `reminazin`

### Fixed
- Stabilized tests to avoid hanging by unref timers and deterministic status updates
- Ensured tests do not keep the event loop alive; disabled reconnection during Jest runs

---

## [1.0.0] - 2025-09-14

### Added
- Initial release of the Homebridge Dreame Vacuum Plugin
- Support for both cloud and local connections
- Control of vacuum functions (start, pause, stop, return to dock)
- Adjustable suction power levels
- Room cleaning support
- Zone cleaning support
- Spot cleaning support
- Battery level monitoring
- Maintenance notifications (filter, brush, side brush, sensor cleaning)
- Mop control (for models with mopping functionality)
- Comprehensive documentation

### Changed
- Complete rewrite of the plugin with TypeScript
- Improved error handling and logging
- Better configuration options

### Fixed
- Various bug fixes and stability improvements
