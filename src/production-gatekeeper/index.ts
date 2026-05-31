#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ProductionGatekeeper, ReviewInput } from "./lib.js";

const server = new Server({
  name: "production-gatekeeper",
  version: "1.0.0",
});

const gatekeeper = new ProductionGatekeeper(process.cwd());

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "review_pr",
        description:
          "Review a PR/branch for production readiness. Analyzes code quality, security, testing, performance, and architecture. Returns a deployment recommendation with risk scoring.",
        inputSchema: {
          type: "object" as const,
          properties: {
            baseBranch: {
              type: "string",
              description:
                "The base branch to compare against (e.g., 'main', 'develop')",
            },
            currentBranch: {
              type: "string",
              description:
                "The feature branch to review (e.g., 'feature/ai-code-reviewer')",
            },
            repoPath: {
              type: "string",
              description:
                "Optional path to the git repository. Defaults to current working directory.",
            },
          },
          required: ["baseBranch", "currentBranch"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "review_pr") {
    const input = request.params.arguments as unknown as ReviewInput;

    if (!input.baseBranch || !input.currentBranch) {
      return {
        content: [
          {
            type: "text",
            text: "Error: baseBranch and currentBranch are required parameters",
          },
        ],
        isError: true,
      };
    }

    try {
      const gk = new ProductionGatekeeper(input.repoPath || process.cwd());
      const result = await gk.reviewPR(input);

      // Format the output as a readable report
      const report = formatReport(result);

      return {
        content: [
          {
            type: "text",
            text: report,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error reviewing PR: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }

  return {
    content: [
      {
        type: "text",
        text: `Unknown tool: ${request.params.name}`,
      },
    ],
    isError: true,
  };
});

function formatReport(result: {
  deploymentStatus: string;
  overallScore: number;
  scores: {
    codeQuality: number;
    productionRisk: number;
    security: number;
    testing: number;
    performance: number;
    architecture: number;
  };
  risks: Array<{
    severity: string;
    file: string;
    issue: string;
  }>;
  recommendations: string[];
  summary: string;
}): string {
  const statusEmoji =
    result.deploymentStatus === "SAFE_TO_DEPLOY"
      ? "🟢"
      : result.deploymentStatus === "DEPLOY_WITH_CAUTION"
        ? "🟡"
        : "🔴";

  let report = `
╔════════════════════════════════════════════════════════════════╗
║                   PRODUCTION GATEKEEPER REPORT                 ║
╚════════════════════════════════════════════════════════════════╝

${statusEmoji} DEPLOYMENT STATUS: ${result.deploymentStatus}
📊 OVERALL SCORE: ${result.overallScore}/100

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

CATEGORY SCORES:
  • Code Quality:      ${result.scores.codeQuality}/100 (25% weight)
  • Production Risk:   ${result.scores.productionRisk}/100 (25% weight)
  • Security:          ${result.scores.security}/100 (20% weight)
  • Testing:           ${result.scores.testing}/100 (15% weight)
  • Performance:       ${result.scores.performance}/100 (10% weight)
  • Architecture:      ${result.scores.architecture}/100 (5% weight)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;

  if (result.risks.length > 0) {
    report += `
IDENTIFIED RISKS (${result.risks.length}):
`;
    const risksByFile = new Map<string, typeof result.risks>();
    for (const risk of result.risks) {
      if (!risksByFile.has(risk.file)) {
        risksByFile.set(risk.file, []);
      }
      risksByFile.get(risk.file)!.push(risk);
    }

    for (const [file, fileRisks] of risksByFile) {
      report += `\n  📄 ${file}\n`;
      for (const risk of fileRisks) {
        const severityIcon =
          risk.severity === "critical"
            ? "🔴"
            : risk.severity === "high"
              ? "🟠"
              : risk.severity === "medium"
                ? "🟡"
                : "🔵";
        report += `     ${severityIcon} [${risk.severity.toUpperCase()}] ${risk.issue}\n`;
      }
    }
  } else {
    report += `\n✅ NO RISKS DETECTED\n`;
  }

  report += `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

RECOMMENDATIONS:
`;

  for (const rec of result.recommendations) {
    report += `  • ${rec}\n`;
  }

  report += `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

SUMMARY: ${result.summary}

╚════════════════════════════════════════════════════════════════╝
`;

  return report;
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
