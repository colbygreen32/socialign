fastlane documentation
----

# Installation

Make sure you have the latest version of the Xcode command line tools installed:

```sh
xcode-select --install
```

For _fastlane_ installation instructions, see [Installing _fastlane_](https://docs.fastlane.tools/#installing-fastlane)

# Available Actions

## iOS

### ios asc_app_info

```sh
[bundle exec] fastlane ios asc_app_info
```

Print Socialign ASC app id and version states (read-only diagnostic)

### ios asc_version_status

```sh
[bundle exec] fastlane ios asc_version_status
```

Print current iOS App Store version states for Socialign only

### ios ensure_asc_app

```sh
[bundle exec] fastlane ios ensure_asc_app
```

Create bundle ID + ASC app record for Socialign only (API key, no 2FA)

### ios build_release_ipa

```sh
[bundle exec] fastlane ios build_release_ipa
```

Build App Store release IPA locally into apps/mobile (no EAS)

### ios submit_testflight

```sh
[bundle exec] fastlane ios submit_testflight
```

Submit the latest Socialign.ipa from apps/mobile to TestFlight

----

This README.md is auto-generated and will be re-generated every time [_fastlane_](https://fastlane.tools) is run.

More information about _fastlane_ can be found on [fastlane.tools](https://fastlane.tools).

The documentation of _fastlane_ can be found on [docs.fastlane.tools](https://docs.fastlane.tools).
