# GitHub MCP Server — zcode Setup

The official GitHub MCP server is configured in zcode (`~/.zcode/cli/config.json`) to provide tools for repos, issues, PRs, code search, and more — all within the zcode agent session.

## Architecture

```
zcode agent
  └─ mcp__github__*  (tools)
       └─ bash wrapper (stdio)
            ├─ sources ~/.zcode/exa.env  (GITHUB_TOKEN)
            └─ exec npx @modelcontextprotocol/server-github
                 └─ GitHub REST/GraphQL API
```

**Why stdio + wrapper instead of direct HTTP/SSE?**

The official GitHub MCP server (`https://api.githubcopilot.com/mcp/`) uses the modern streamable HTTP transport. zcode's MCP client supports HTTP servers, but the OAuth flow requires a browser that the agent can't always open. The stdio wrapper pattern lets us source a PAT from an env file instead — no browser, no OAuth dance, and the PAT is never written to `config.json`.

## Prerequisites

1. **zcode installed** with `~/.zcode/cli/config.json`
2. **GitHub PAT** with scopes: `repo`, `read:org`, `read:user`, `gist`, `notifications`
3. **PAT stored** in `~/.zcode/exa.env` (mode 600):
   ```bash
   echo 'export GITHUB_TOKEN=github_pat_xxxxx' >> ~/.zcode/exa.env
   chmod 600 ~/.zcode/exa.env
   ```

## Setup

```bash
# From the web-cms repo root:
bash ops/scripts/setup-github-mcp.sh
```

This is **idempotent** — re-running updates the entry in place.

### Verify

```bash
bash ops/scripts/setup-github-mcp.sh --check
# exit 0 = configured correctly
# exit 1 = missing or misconfigured (prints what's wrong)
```

### Remove

```bash
bash ops/scripts/setup-github-mcp.sh --remove
```

## Usage

After restarting zcode (or using `/mcp` to reload), GitHub tools are available as `mcp__github__*`. Ask the agent naturally:

- "List my GitHub repos"
- "Show open issues in kwanter/web-cms"
- "Create a PR for the current branch"
- "Search for code containing 'PUBLIC_DISK_ROOT' in this repo"

## Token Security

- The PAT is stored **only** in `~/.zcode/exa.env` (mode 600)
- `~/.zcode/cli/config.json` contains **no token value** — only a reference to the env file
- The setup script **never echoes** the token
- **Revoke and rotate** the PAT periodically at https://github.com/settings/tokens
- If the token is compromised, revoke it immediately and generate a new one

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `401 Unauthorized` | PAT is expired or missing scopes. Regenerate with `repo` + `read:org`. |
| `403 Rate limit` | GitHub API rate limit hit. Wait or use a PAT with higher limits. |
| Tools not appearing | Run `/mcp` to reload. Check `bash ops/scripts/setup-github-mcp.sh --check`. |
| `npx` not found | Install Node 20+ (`brew install node` or `nvm install 22`). |

## Files

| File | Purpose |
|------|---------|
| `~/.zcode/cli/config.json` | zcode MCP server registry (github entry) |
| `~/.zcode/exa.env` | Secrets file (GITHUB_TOKEN, mode 600) |
| `ops/scripts/setup-github-mcp.sh` | Idempotent install/check/remove script |
| `docs/dev/zcode-github-mcp.md` | This document |
