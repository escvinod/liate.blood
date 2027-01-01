# `studio/engine/` — Bundled Blood `v0.6.1` Runtime Artifacts

Prebuilt directly from `escvinod/liate.blood` (`Blood 0.0.28`, `caps: []`, `0` `unsafe`, `0` unaudited `pkg/tls`).

| Artifact | Size | Purpose |
| --- | ---: | --- |
| `liate.wasm` | `275,357 B` (`268.9 KiB` raw / `97.5 KiB` gz, `0` host imports) | Cloudflare Workers deploy core (`targets/cloudflare/wrangler.toml`) |
| `liate.exe` | `2,122,752 B` (`2.02 MiB`) | Local native Blood CLI + 40-tool `stdio` MCP server (`./engine/liate.exe mcp`) |

## Rebuild From Repo Root

```sh
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
blood build liate_cli.main -o target/liate.exe
cp target/liate.wasm target/liate.exe studio/engine/
```

## Deploy to Cloudflare Workers

```sh
cd ../targets/cloudflare
npx wrangler deploy
```
