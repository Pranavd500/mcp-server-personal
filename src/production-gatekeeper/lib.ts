import { SimpleGit, simpleGit } from "simple-git";

export interface ReviewInput {
  baseBranch: string;
  currentBranch: string;
  repoPath?: string;
}

export interface RiskItem {
  severity: "critical" | "high" | "medium" | "low";
  file: string;
  issue: string;
  line?: number;
}

export interface ReviewOutput {
  deploymentStatus: "SAFE_TO_DEPLOY" | "DEPLOY_WITH_CAUTION" | "BLOCK_DEPLOYMENT";
  overallScore: number;
  scores: {
    codeQuality: number;
    productionRisk: number;
    security: number;
    testing: number;
    performance: number;
    architecture: number;
  };
  risks: RiskItem[];
  recommendations: string[];
  summary: string;
}

export class ProductionGatekeeper {
  private git: SimpleGit;
  private repoPath: string;

  constructor(repoPath: string = ".") {
    this.repoPath = repoPath;
    this.git = simpleGit(repoPath);
  }

  async reviewPR(input: ReviewInput): Promise<ReviewOutput> {
    try {
      // Get the diff between branches
      const diff = await this.git.diff([
        `${input.baseBranch}...${input.currentBranch}`,
      ]);

      // Parse the diff to extract changed files and their content
      const changedFiles = this.parseGitDiff(diff);

      // Analyze each category
      const codeQualityScore = this.analyzeCodeQuality(changedFiles);
      const productionRiskScore = this.analyzeProductionRisk(changedFiles);
      const securityScore = this.analyzeSecurity(changedFiles);
      const testingScore = this.analyzeTesting(changedFiles);
      const performanceScore = this.analyzePerformance(changedFiles);
      const architectureScore = this.analyzeArchitecture(changedFiles);

      // Collect all risks
      const risks = this.collectRisks(changedFiles);

      // Calculate weighted overall score
      const overallScore = this.calculateWeightedScore({
        codeQuality: codeQualityScore,
        productionRisk: productionRiskScore,
        security: securityScore,
        testing: testingScore,
        performance: performanceScore,
        architecture: architectureScore,
      });

      // Determine deployment status
      const deploymentStatus = this.determineDeploymentStatus(overallScore);

      // Generate recommendations
      const recommendations = this.generateRecommendations(
        risks,
        codeQualityScore,
        testingScore,
        securityScore
      );

      // Generate summary
      const summary = this.generateSummary(
        deploymentStatus,
        overallScore,
        risks.length
      );

      return {
        deploymentStatus,
        overallScore,
        scores: {
          codeQuality: codeQualityScore,
          productionRisk: productionRiskScore,
          security: securityScore,
          testing: testingScore,
          performance: performanceScore,
          architecture: architectureScore,
        },
        risks,
        recommendations,
        summary,
      };
    } catch (error) {
      throw new Error(
        `Failed to review PR: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private parseGitDiff(diff: string): Map<string, string> {
    const files = new Map<string, string>();
    const fileBlocks = diff.split(/^diff --git/m);

    for (const block of fileBlocks) {
      if (!block.trim()) continue;

      const fileMatch = block.match(/a\/(.+?)\s+b\/(.+?)$/m);
      if (fileMatch) {
        const fileName = fileMatch[2];
        files.set(fileName, block);
      }
    }

    return files;
  }

  private analyzeCodeQuality(files: Map<string, string>): number {
    let score = 100;
    let issues = 0;

    for (const [fileName, content] of files) {
      // Check for large functions (>50 lines added)
      const addedLines = (content.match(/^\+(?!\+\+)/gm) || []).length;
      if (addedLines > 50) {
        issues += 5;
      }

      // Check for duplicate code patterns
      if (content.match(/\+.*\+.*\+.*\+/)) {
        issues += 3;
      }

      // Check for missing error handling
      if (
        content.match(/\+.*try\s*\{/) &&
        !content.match(/\+.*catch\s*\(/)
      ) {
        issues += 5;
      }

      // Check for poor naming (single letter variables in new code)
      if (content.match(/\+\s*(let|const|var)\s+[a-z]\s*=/)) {
        issues += 2;
      }
    }

    return Math.max(0, score - issues);
  }

  private analyzeProductionRisk(files: Map<string, string>): number {
    let score = 100;
    let issues = 0;

    for (const [fileName, content] of files) {
      // Check for environment variable changes
      if (fileName.includes(".env") || content.match(/\+.*process\.env/)) {
        issues += 10;
      }

      // Check for config changes
      if (
        fileName.includes("config") ||
        fileName.includes("settings") ||
        fileName.includes(".yml") ||
        fileName.includes(".yaml")
      ) {
        issues += 8;
      }

      // Check for database migration patterns
      if (
        fileName.includes("migration") ||
        fileName.includes("schema") ||
        content.match(/\+.*ALTER\s+TABLE|CREATE\s+TABLE/i)
      ) {
        issues += 15;
      }

      // Check for API contract changes
      if (
        fileName.includes("api") ||
        fileName.includes("route") ||
        content.match(/\+.*export.*interface|type.*=/)
      ) {
        issues += 5;
      }

      // Check for dependency updates
      if (
        fileName.includes("package.json") ||
        fileName.includes("requirements.txt")
      ) {
        issues += 7;
      }
    }

    return Math.max(0, score - issues);
  }

  private analyzeSecurity(files: Map<string, string>): number {
    let score = 100;
    let issues = 0;

    for (const [fileName, content] of files) {
      // Check for hardcoded secrets
      if (
        content.match(
          /\+.*(?:password|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"]+['"]/i
        )
      ) {
        issues += 20;
      }

      // Check for unsafe SQL
      if (
        content.match(/\+.*query\s*\(\s*['"`].*\$|concat|interpolate/i) ||
        content.match(/\+.*sql\s*`.*\$\{/)
      ) {
        issues += 15;
      }

      // Check for missing auth checks
      if (
        (fileName.includes("route") || fileName.includes("api")) &&
        !content.match(/\+.*auth|middleware|permission|role/i)
      ) {
        issues += 10;
      }

      // Check for exposed credentials in comments
      if (content.match(/\+.*(?:password|secret|key)\s*[:=]/i)) {
        issues += 12;
      }

      // Check for eval or dangerous functions
      if (content.match(/\+.*eval\s*\(|Function\s*\(|exec\s*\(/)) {
        issues += 25;
      }
    }

    return Math.max(0, score - issues);
  }

  private analyzeTesting(files: Map<string, string>): number {
    let score = 100;
    let issues = 0;

    const hasTests = Array.from(files.keys()).some((f) =>
      f.match(/\.test\.|\.spec\.|__tests__/)
    );

    // Check for new code without tests
    const codeFiles = Array.from(files.keys()).filter(
      (f) =>
        f.match(/\.(ts|js|py)$/) &&
        !f.match(/\.test\.|\.spec\.|__tests__/)
    );

    if (codeFiles.length > 0 && !hasTests) {
      issues += 30;
    }

    // Check for CI workflow
    const hasCIConfig = Array.from(files.keys()).some((f) =>
      f.match(/\.github\/workflows|\.gitlab-ci|\.circleci/)
    );

    if (codeFiles.length > 0 && !hasCIConfig) {
      issues += 15;
    }

    // Check test coverage concerns
    if (codeFiles.length > 5) {
      issues += 10;
    }

    return Math.max(0, score - issues);
  }

  private analyzePerformance(files: Map<string, string>): number {
    let score = 100;
    let issues = 0;

    for (const [fileName, content] of files) {
      // Check for N+1 query patterns
      if (
        content.match(/\+.*for\s*\(.*\)\s*\{[\s\S]*?query|select/i) ||
        content.match(/\+.*\.map\s*\(.*=>.*query|select/i)
      ) {
        issues += 15;
      }

      // Check for unnecessary loops
      if (content.match(/\+.*for\s*\(.*\)\s*\{[\s\S]*?for\s*\(/)) {
        issues += 8;
      }

      // Check for expensive API calls
      if (
        content.match(/\+.*fetch|axios|http\.get|http\.post/) &&
        !content.match(/cache|memo/)
      ) {
        issues += 5;
      }

      // Check for synchronous operations that should be async
      if (
        content.match(/\+.*readFileSync|writeFileSync|require\s*\(/) &&
        fileName.match(/\.ts$/)
      ) {
        issues += 5;
      }
    }

    return Math.max(0, score - issues);
  }

  private analyzeArchitecture(files: Map<string, string>): number {
    let score = 100;
    let issues = 0;

    for (const [fileName, content] of files) {
      // Check for layer violations (e.g., controller importing from controller)
      if (
        fileName.includes("controller") &&
        content.match(/\+.*import.*from.*controller/)
      ) {
        issues += 10;
      }

      // Check for circular dependencies
      if (content.match(/\+.*import.*from.*\.\.\//)) {
        issues += 5;
      }

      // Check for over-coupling (too many imports)
      const importCount = (content.match(/\+.*import\s+\{/g) || []).length;
      if (importCount > 10) {
        issues += 8;
      }

      // Check for god objects (files with too many exports)
      const exportCount = (content.match(/\+.*export\s+/g) || []).length;
      if (exportCount > 15) {
        issues += 5;
      }
    }

    return Math.max(0, score - issues);
  }

  private collectRisks(files: Map<string, string>): RiskItem[] {
    const risks: RiskItem[] = [];

    for (const [fileName, content] of files) {
      // Critical: Hardcoded secrets
      if (
        content.match(
          /\+.*(?:password|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"]+['"]/i
        )
      ) {
        risks.push({
          severity: "critical",
          file: fileName,
          issue: "Hardcoded secret or credential detected",
        });
      }

      // Critical: Unsafe SQL
      if (content.match(/\+.*sql\s*`.*\$\{/)) {
        risks.push({
          severity: "critical",
          file: fileName,
          issue: "Potential SQL injection vulnerability",
        });
      }

      // High: Missing error handling
      if (
        content.match(/\+.*try\s*\{/) &&
        !content.match(/\+.*catch\s*\(/)
      ) {
        risks.push({
          severity: "high",
          file: fileName,
          issue: "Missing error handling around try block",
        });
      }

      // High: Database migration without rollback
      if (
        fileName.includes("migration") &&
        !content.match(/\+.*down|rollback|revert/i)
      ) {
        risks.push({
          severity: "high",
          file: fileName,
          issue: "Database migration without rollback plan",
        });
      }

      // Medium: N+1 query pattern
      if (
        content.match(/\+.*for\s*\(.*\)\s*\{[\s\S]*?query|select/i) ||
        content.match(/\+.*\.map\s*\(.*=>.*query|select/i)
      ) {
        risks.push({
          severity: "medium",
          file: fileName,
          issue: "Potential N+1 query pattern detected",
        });
      }

      // Medium: Missing tests for new code
      if (
        fileName.match(/\.(ts|js|py)$/) &&
        !fileName.match(/\.test\.|\.spec\.|__tests__/) &&
        content.match(/\+.*export\s+(?:function|class|const)/)
      ) {
        risks.push({
          severity: "medium",
          file: fileName,
          issue: "New exported code without corresponding tests",
        });
      }

      // Low: Poor naming
      if (content.match(/\+\s*(let|const|var)\s+[a-z]\s*=/)) {
        risks.push({
          severity: "low",
          file: fileName,
          issue: "Single-letter variable names reduce code clarity",
        });
      }
    }

    return risks;
  }

  private calculateWeightedScore(scores: {
    codeQuality: number;
    productionRisk: number;
    security: number;
    testing: number;
    performance: number;
    architecture: number;
  }): number {
    const weights = {
      codeQuality: 0.25,
      productionRisk: 0.25,
      security: 0.2,
      testing: 0.15,
      performance: 0.1,
      architecture: 0.05,
    };

    const weighted =
      scores.codeQuality * weights.codeQuality +
      scores.productionRisk * weights.productionRisk +
      scores.security * weights.security +
      scores.testing * weights.testing +
      scores.performance * weights.performance +
      scores.architecture * weights.architecture;

    return Math.round(weighted);
  }

  private determineDeploymentStatus(
    score: number
  ): "SAFE_TO_DEPLOY" | "DEPLOY_WITH_CAUTION" | "BLOCK_DEPLOYMENT" {
    if (score >= 90) return "SAFE_TO_DEPLOY";
    if (score >= 70) return "DEPLOY_WITH_CAUTION";
    return "BLOCK_DEPLOYMENT";
  }

  private generateRecommendations(
    risks: RiskItem[],
    codeQualityScore: number,
    testingScore: number,
    securityScore: number
  ): string[] {
    const recommendations: string[] = [];

    // Critical risks
    const criticalRisks = risks.filter((r) => r.severity === "critical");
    if (criticalRisks.length > 0) {
      recommendations.push(
        `Fix ${criticalRisks.length} critical issue(s) before deployment`
      );
    }

    // Code quality
    if (codeQualityScore < 80) {
      recommendations.push("Refactor large functions and improve code clarity");
    }

    // Testing
    if (testingScore < 80) {
      recommendations.push("Add unit and integration tests for new code");
    }

    // Security
    if (securityScore < 90) {
      recommendations.push("Review security practices and remove hardcoded secrets");
    }

    // High severity risks
    const highRisks = risks.filter((r) => r.severity === "high");
    if (highRisks.length > 0) {
      recommendations.push(
        `Address ${highRisks.length} high-severity issue(s): ${highRisks.map((r) => r.issue).join(", ")}`
      );
    }

    if (recommendations.length === 0) {
      recommendations.push("Code review passed with no major concerns");
    }

    return recommendations;
  }

  private generateSummary(
    status: string,
    score: number,
    riskCount: number
  ): string {
    const statusEmoji =
      status === "SAFE_TO_DEPLOY"
        ? "🟢"
        : status === "DEPLOY_WITH_CAUTION"
          ? "🟡"
          : "🔴";

    return `${statusEmoji} ${status} (Score: ${score}/100, ${riskCount} risk(s) found)`;
  }
}
