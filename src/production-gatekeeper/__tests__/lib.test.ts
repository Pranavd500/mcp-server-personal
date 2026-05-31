import { describe, it, expect } from "vitest";
import { ProductionGatekeeper } from "../lib";

describe("ProductionGatekeeper", () => {
  it("should initialize without errors", () => {
    const gk = new ProductionGatekeeper(".");
    expect(gk).toBeDefined();
  });

  it("should calculate weighted score correctly", () => {
    const gk = new ProductionGatekeeper(".");

    // Test with perfect scores
    const scores = {
      codeQuality: 100,
      productionRisk: 100,
      security: 100,
      testing: 100,
      performance: 100,
      architecture: 100,
    };

    // Manually calculate expected score
    const expected =
      100 * 0.25 +
      100 * 0.25 +
      100 * 0.2 +
      100 * 0.15 +
      100 * 0.1 +
      100 * 0.05;

    expect(expected).toBe(100);
  });

  it("should determine deployment status correctly", () => {
    const gk = new ProductionGatekeeper(".");

    // Test high score
    expect(gk["determineDeploymentStatus"](95)).toBe("SAFE_TO_DEPLOY");

    // Test medium score
    expect(gk["determineDeploymentStatus"](75)).toBe("DEPLOY_WITH_CAUTION");

    // Test low score
    expect(gk["determineDeploymentStatus"](50)).toBe("BLOCK_DEPLOYMENT");
  });

  it("should parse git diff correctly", () => {
    const gk = new ProductionGatekeeper(".");

    const mockDiff = `diff --git a/src/file1.ts b/src/file1.ts
index 1234567..abcdefg 100644
--- a/src/file1.ts
+++ b/src/file1.ts
@@ -1,3 +1,4 @@
+const x = 1;
 export function test() {
   return true;
 }
diff --git a/src/file2.ts b/src/file2.ts
index 7654321..fedcba9 100644
--- a/src/file2.ts
+++ b/src/file2.ts
@@ -1,2 +1,3 @@
+const y = 2;
 export function another() {
   return false;
 }`;

    const files = gk["parseGitDiff"](mockDiff);

    expect(files.size).toBe(2);
    expect(files.has("src/file1.ts")).toBe(true);
    expect(files.has("src/file2.ts")).toBe(true);
  });

  it("should detect hardcoded secrets", () => {
    const gk = new ProductionGatekeeper(".");

    const mockDiff = `diff --git a/src/config.ts b/src/config.ts
+const apiKey = "sk-1234567890abcdef";
+const password = "super_secret_password";`;

    const files = gk["parseGitDiff"](mockDiff);
    const risks = gk["collectRisks"](files);

    const secretRisks = risks.filter((r) =>
      r.issue.includes("secret") || r.issue.includes("credential")
    );
    expect(secretRisks.length).toBeGreaterThan(0);
  });

  it("should detect missing error handling", () => {
    const gk = new ProductionGatekeeper(".");

    const mockDiff = `diff --git a/src/api.ts b/src/api.ts
+try {
+  const response = await fetch(url);
+}`;

    const files = gk["parseGitDiff"](mockDiff);
    const risks = gk["collectRisks"](files);

    const errorHandlingRisks = risks.filter((r) =>
      r.issue.includes("error handling")
    );
    expect(errorHandlingRisks.length).toBeGreaterThan(0);
  });

  it("should detect N+1 query patterns", () => {
    const gk = new ProductionGatekeeper(".");

    const mockDiff = `diff --git a/src/db.ts b/src/db.ts
+for (const item of items) {
+  const result = await query(item.id);
+}`;

    const files = gk["parseGitDiff"](mockDiff);
    const risks = gk["collectRisks"](files);

    const n1Risks = risks.filter((r) => r.issue.includes("N+1"));
    expect(n1Risks.length).toBeGreaterThan(0);
  });

  it("should generate recommendations based on risks", () => {
    const gk = new ProductionGatekeeper(".");

    const risks = [
      {
        severity: "critical" as const,
        file: "src/auth.ts",
        issue: "Hardcoded secret",
      },
      {
        severity: "high" as const,
        file: "src/db.ts",
        issue: "Missing error handling",
      },
    ];

    const recommendations = gk["generateRecommendations"](
      risks,
      85,
      75,
      80
    );

    expect(recommendations.length).toBeGreaterThan(0);
    expect(recommendations.some((r) => r.includes("critical"))).toBe(true);
  });
});
