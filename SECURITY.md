# Security policy

## Scope and supported builds

Report security problems in the current main source, the newest official Android release, or the official web tools. Older versions may not receive fixes. Version 2.0 is development source until a signed release is published; do not rely on it for sensitive production work until tested.

## Report privately

Use the repository [Security tab](https://github.com/DeathOFive/PrepMallow/security) and select **Report a vulnerability** if private vulnerability reporting is enabled. If unavailable, use a private contact method published by the maintainer on their [GitHub profile](https://github.com/DeathOFive). If neither route is available, open an issue requesting a private reporting channel without including vulnerability details. Do not post exploit payloads, private files, credentials or unredacted logs publicly.

Include affected release/commit, platform, steps using synthetic files, expected and actual behavior, potential impact, and suggested fix if known. Allow time for triage; no fixed SLA or bounty is promised. Coordinate disclosure with the maintainer.

## Security design

The WebView serves bundled resources and blocks network loads. The native installer uses HTTPS and a pinned SHA-256 for the required model. Chat inference uses the installed model only; the model installer requires HTTPS on initial setup. System file pickers provide scoped access; exports are explicit. Treat every input and decoded document as untrusted. See [architecture](docs/architecture.md). Report regressions in origin isolation, archive traversal, memory exhaustion, unsafe imports/exports, metadata handling and dependency vulnerabilities.

## Download authenticity

Use official [GitHub releases](https://github.com/DeathOFive/PrepMallow/releases). Compare the SHA-256 digest with a trusted publisher source; use Android SDK `apksigner verify --verbose --print-certs` to verify signatures and compare certificate fingerprints with a trusted release. F-Droid may use a different signer. Never disclose signing keys or passwords. A checksum alone does not establish publisher identity.
