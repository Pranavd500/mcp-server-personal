import { ProductionGatekeeper } from './dist/lib.js';

async function test() {
  try {
    const gk = new ProductionGatekeeper('/Users/pranav/mcp-demo/servers');
    const result = await gk.reviewPR({
      baseBranch: 'main',
      currentBranch: 'feature/ai-code-reviewer'
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Error:', error.message);
  }
}

test();
