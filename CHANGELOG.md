# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]


## [5.0.0] - 2026-12-08
### Breaking changes
  - Node.js 22.17 or later is required (Node.js 26 LTS recommended)
  - The package is now a native ES module, published without build step (no more `dist` folder).
    `require('ssh-deploy-release')` still works on supported Node.js versions
  - The `compression` option now also sets the compression level of the archive in archive mode
  - Archive mode: `exclude` patterns are now matched with Node.js `path.matchesGlob()`:
    wildcards no longer match names starting with a dot
  - The callbacks of `deployRelease()`, `removeRelease()` and `rollbackToPreviousRelease()` now receive
    an error (or `null`) as first argument
  - Removed the undocumented and unused `gzip` option
### Added
  - Ability to configure the archive compression level using the `compression` option (closes [#22])
  - `rsyncOptions` can be an array of options
  - `archiveName` can be a path (ex: in a temporary folder), only its file name is used on the remote server
  - End-to-end tests against a real SSH server, using Docker (closes [#18])
### Fixed
  - Synchronize mode: passwords and passphrases with special characters, which were also leaked in the
    command line; they are now given to `sshpass` using the `SSHPASS` environment variable (fixes [#25])
  - Archive mode: "size mismatch" error when the archive is created inside `localPath`,
    the archive is now automatically excluded (fixes [#19])
  - `ERR_REQUIRE_ESM` error when loading the package (fixes [#37])
  - `rsyncOptions` given as a string were split into characters
  - A `null` password was used as a password in synchronize mode
  - Errors are now passed to the callback, and the connection is closed (rollback without previous release
    used to stop silently)
  - Rollback: trailing slash in the name of the renamed release
  - Compression errors and remote commands that cannot be executed now stop the deployment instead of crashing
    or hanging
  - Invalid `onBeforeConnect` option no longer hangs the deployment
### Updated
  - Replaced `archiver` by `tar` and `yazl`, removed `chai`, `extend`, `filesize`, `lodash` and `moment` dependencies
  - Bumped all dependencies to their latest version (`chalk` 6, `ora` 10, `ssh2` 1.17...): no known vulnerability
  - Tests now use the Node.js test runner


## [4.0.1] - 2022-06-02
### Fixed
  - Bug introduced in 4.0.0 that broke deploying in archive mode


## [4.0.0] - 2022-06-02 [YANKED]
### Breaking change
  - fix the `remote.upload()` function (fixes [#29], closes [#30], thanks [@xstable]). 
  Read [the documentation](https://github.com/la-haute-societe/ssh-deploy-release#context-object) for more details
### Added
  - Ability to provide a custom connection using the `onBeforeConnect` callback
  - Ability to use the password authentication feature of ssh2 (see [#27] thanks [@Sibyx])
### Updated
  - Bump ssh2 to 1.10.0


## [3.0.5] - 2021-06-24
## [3.0.4] - 2020-02-27
## [3.0.3] - 2020-01-28
## [3.0.2] - 2020-01-28
## [3.0.1] - 2020-01-16
## [3.0.0] - 2019-10-23

[#27]: https://github.com/la-haute-societe/ssh-deploy-release/issues/27
[#29]: https://github.com/la-haute-societe/ssh-deploy-release/issues/29
[#30]: https://github.com/la-haute-societe/ssh-deploy-release/pull/30
[@xstable]: https://github.com/xstable
[@Sibyx]: https://github.com/Sibyx

[#18]: https://github.com/la-haute-societe/ssh-deploy-release/issues/18
[#19]: https://github.com/la-haute-societe/ssh-deploy-release/issues/19
[#22]: https://github.com/la-haute-societe/ssh-deploy-release/issues/22
[#25]: https://github.com/la-haute-societe/ssh-deploy-release/issues/25
[#37]: https://github.com/la-haute-societe/ssh-deploy-release/issues/37

[Unreleased]: https://github.com/la-haute-societe/ssh-deploy-release/compare/5.0.0...HEAD
[5.0.0]: https://github.com/la-haute-societe/ssh-deploy-release/compare/4.0.1...5.0.0
[4.0.1]: https://github.com/la-haute-societe/ssh-deploy-release/compare/4.0.0...4.0.1
[4.0.0]: https://github.com/la-haute-societe/ssh-deploy-release/compare/3.0.5...4.0.0
[3.0.5]: https://github.com/la-haute-societe/ssh-deploy-release/compare/3.0.4...3.0.5
[3.0.4]: https://github.com/la-haute-societe/ssh-deploy-release/compare/3.0.3...3.0.4
[3.0.3]: https://github.com/la-haute-societe/ssh-deploy-release/compare/3.0.2...3.0.3
[3.0.2]: https://github.com/la-haute-societe/ssh-deploy-release/compare/3.0.1...3.0.2
[3.0.1]: https://github.com/la-haute-societe/ssh-deploy-release/compare/3.0.0...3.0.1
[3.0.0]: https://github.com/la-haute-societe/ssh-deploy-release/releases/tag/3.0.0
