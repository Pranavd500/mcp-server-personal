import { ProductionGatekeeper } from './dist/lib.js';

async function test() {
  try {
    // Create a mock diff with issues
    const gk = new ProductionGatekeeper('/Users/pranav/mcp-demo/servers');
    
    // Test the analysis methods directly
    const mockFiles = new Map([
      ['src/auth.ts', `
+const apiKey = "sk-1234567890abcdef";
+try {
+  const response = await fetch(url);
+}
+for (const item of items) {
+  const result = await query(item.id);
+}
      `],
      ['src/config.ts', `
+process.env.DATABASE_URL = "postgres://...";
+export const SECRET = "hardcoded_secret";
      `]
    ]);
    
    const risks = gk['collectRisks'](mockFiles);
    console.log('Detected Risks:');
    console.log(JSON.stringify(risks, null, 2));
  } catch (error) {
    console.error('Error:', error.message);
  }
}

test();
