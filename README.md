# Cocollab Desktop

An open-source, batteries-included desktop client for **DeepSeek Harness (`@deepseek-ai/dsh`)** designed for non-technical users.

It bundles the DSH runtime inside Electron so users do not need to install Node.js, pnpm, or manually edit YAML configs, and supports connecting to any **New-API / OpenAI-compatible** gateway (pre-configured with `https://api.cocollab.top` by default, customizable on the login screen).

## Features

- **Zero-setup DSH Runtime**: Ships Electron's embedded Node.js + `@deepseek-ai/dsh` out of the box.
- **One-click Login & Auto-configuration**: Sign in with gateway credentials or an `sk-...` API token; automatically generates `$DSH_HOME/profiles/web/cordis.patch.yml` with the gateway's live LLM & image models.
- **Live Balance Bar**: Displays real-time remaining balance in the top bar with one-click refresh and top-up link.
- **Unified LLM + Image Generation**: Includes the open-source `plugins/brand-image-gen` DSH tool plugin (`generate_image` and `image_edit`) sharing the same gateway URL and API token.
- **Custom Gateway Support**: Expand **Advanced: Custom Gateway** on the login screen to point to any self-hosted New-API / OpenAI-compatible server.

## Development

```bash
pnpm install
pnpm dev
```

## Building Installers

```bash
pnpm build:win   # Windows NSIS installer + portable ZIP in release/
pnpm build:mac   # macOS DMG in release/
```

## Open-Source License & Attribution

- This project is licensed under the **MIT License** — see [LICENSE](LICENSE).
- Powered by [DeepSeek Harness (`@deepseek-ai/dsh`)](https://github.com/deepseek-ai/deepseek-harness), licensed under the MIT License — see [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

### Team roles

- **Committers and Reviewers**: [A8Z0RB](https://github.com/A8Z0RB)
- **Approvers**: [A8Z0RB](https://github.com/A8Z0RB)

### Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

Official release binaries are built transparently via GitHub Actions (`.github/workflows/release.yml`).
