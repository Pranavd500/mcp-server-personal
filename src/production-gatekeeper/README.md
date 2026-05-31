# Production Gatekeeper MCP Server

An AI-powered MCP server for PR code review and deployment readiness assessment. Analyzes code changes across multiple dimensions and provides a deployment recommendation with risk scoring.

## Features

- **Comprehensive Code Analysis**: Reviews code quality, security, testing, performance, and architecture
- **Risk Scoring**: Weighted scoring system (0-100) across 6 categories
- **Deployment Verdict**: Clear recommendation (🟢 SAFE_TO_DEPLOY, 🟡 DEPLOY_WITH_CAUTION, 🔴 BLOCK_DEPLOYMENT)
- **Detailed Reporting**: Identifies specific risks with severity levels and file locations
- **Actionable Recommendations**: Provides concrete steps to address issues

## Scoring Categories

| Category | Weight | Checks |
|----------|--------|--------|
| Code Quality | 25% | Large functions, duplicate code, error handling, naming, dead code |
| Production Risk | 25% | Environment changes, config changes, migrations, API changes, dependencies |
| Security | 20% | Hardcoded secrets, SQL injection, auth checks, exposed credentials |
| Testing | 15% | Test coverage, CI workflow, new code without tests |
| Performance | 10% | N+1 queries, unnecessary loops, expensive API calls |
| Architecture | 5% | Layer violations, circular dependencies, over-coupling |

## Deployment Verdict Logic

- **90+**: 🟢 SAFE_TO_DEPLOY
- **70-89**: 🟡 DEPLOY_WITH_CAUTION
- **<70**: 🔴 BLOCK_DEPLOYMENT

## Usage

### With Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "production-gatekeeper": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-production-gatekeeper"
      ]
    }
  }
}
```

### Tool: `review_pr`

Reviews a PR/branch for production readiness.

**Input:**
```json
{
  "baseBranch": "main",
  "currentBranch": "feature/ai-code-reviewer",
  "repoPath": "/path/to/repo"  // optional
}
```

**Output:**
```
🟢 DEPLOYMENT STATUS: SAFE_TO_DEPLOY
📊 OVERALL SCORE: 87/100

CATEGORY SCORES:
  • Code Quality:      90/100 (25% weight)
  • Production Risk:   82/100 (25% weight)
  • Security:          95/100 (20% weight)
  • Testing:           75/100 (15% weight)
  • Performance:       85/100 (10% weight)
  • Architecture:      88/100 (5% weight)

IDENTIFIED RISKS (1):
  📄 src/auth.ts
     🟡 [MEDIUM] Missing error handling around token validation

RECOMMENDATIONS:
  • Add integration tests for login flow
  • Validate JWT expiration handling

SUMMARY: 🟢 SAFE_TO_DEPLOY (Score: 87/100, 1 risk(s) found)
```

## Example Workflow

1. Developer creates a PR from `feature/ai-code-reviewer` to `main`
2. User asks: "Review this branch and tell me if it's safe for production"
3. MCP tool reads git diff between branches
4. Analyzes changed files for issues
5. Returns deployment recommendation with risk assessment
6. Developer can address issues and re-run the review

## Building

```bash
npm run build
```

## Testing

```bash
npm run test
```

## Development

```bash
npm run watch
```

## Architecture

- **lib.ts**: Core analysis engine with scoring logic
- **index.ts**: MCP server implementation with tool registration
- **__tests__**: Test suite for analysis functions

The server uses `simple-git` to read git diffs and analyzes the changes using pattern matching and heuristics to identify potential issues across all categories.
