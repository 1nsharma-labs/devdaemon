# DevDaemon

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![CI](https://github.com/1nsharma-labs/devdaemon/actions/workflows/ci.yml/badge.svg)](https://github.com/1nsharma-labs/devdaemon/actions/workflows/ci.yml)
[![Fund](https://img.shields.io/badge/Sponsor-Polar.sh-7C3AED.svg)](https://polar.sh/1nsharma-labs)

> Zero-dependency Autonomous Terminal Error Interceptor, Port Conflict Resolver & Native MCP Server for developers and coding agents.

## Architecture

```mermaid
flowchart LR
    T["Terminal / MCP Client"] --> E["ExecInterceptor"]
    E -->|"Exit != 0"| C["ErrorClassifier (Sub-5ms Patterns)"]
    C -->|"EADDRINUSE"| P["PortManager (netstat/lsof + kill)"]
    C -->|"Missing Pkg / Git / Env"| F["1-Line Root-Cause Fix"]
    E --> M["DevDaemonMcpServer (stdio)"]
```

## Key Features

- **Real Port Reclamation:** Uses native OS inspection (`netstat` on Windows, `lsof` on macOS/Linux) with safe `execFileSync` process termination.
- **Instant Error Classification:** Diagnoses `EADDRINUSE`, missing Node/Python dependencies, Git rejected pushes, and runtime stack traces in `< 5ms`.
- **Command Interception:** Wraps shell runs (`devdaemon run "<cmd>"`) and automatically diagnoses or heals port conflicts.
- **Native MCP Server:** Run `devdaemon mcp` to expose `devdaemon_diagnose_error`, `devdaemon_free_port`, and `devdaemon_run_safe` over `stdio`.

## 30-Second Quickstart

```bash
git clone https://github.com/1nsharma-labs/devdaemon.git
cd devdaemon

# Run a command with live error interception
node core/src/cli/index.js run "npm test"

# Reclaim an occupied TCP port
node core/src/cli/index.js kill-port 3000

# Launch MCP stdio server
npm run mcp
```

## Development

```bash
npm run build
npm run lint
npm test
```

## License

[MIT](./LICENSE) © 2026 [1nsharma-labs](https://github.com/1nsharma-labs)
