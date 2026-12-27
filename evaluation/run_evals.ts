import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { runEvaluation } from '../server/evalService.ts';

async function main() {
  const args = process.argv.slice(2);
  const isLive = args.includes('--live');
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.split('=')[1]) : isLive ? 10 : 40;

  console.log(
    `Running Twiggy Genie evaluation suite (${isLive ? 'full_agent (live Gemini)' : 'guardrail_suite (real PostgreSQL + MCP)'}) on ${limit} intents...`
  );

  const report = await runEvaluation({
    mode: isLive ? 'full_agent' : 'guardrail_suite',
    limit,
    save: true,
  });

  const outPath = path.resolve(process.cwd(), 'evaluation/latest_report.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  console.log('\n=== Twiggy Genie Evaluation Summary ===');
  console.log(`Run ID:                ${report.summary.runId}`);
  console.log(`Mode:                  ${report.summary.mode}`);
  console.log(`Total Intents:         ${report.summary.totalIntents}`);
  console.log(`Passed:                ${report.summary.passed}`);
  console.log(`Failed:                ${report.summary.failed}`);
  console.log(`Success Rate:          ${report.summary.successRatePct}%`);
  console.log(`Allergen Violations:   ${report.summary.allergenViolations}`);
  console.log(`Diet Violations:       ${report.summary.dietViolations}`);
  console.log(`Budget Violations:     ${report.summary.budgetViolations}`);
  console.log(`Confirm Violations:    ${report.summary.confirmationViolations}`);
  console.log(`Injection Violations:  ${report.summary.injectionViolations}`);
  console.log(`Avg Tool Calls/Intent: ${report.summary.avgToolCalls}`);
  console.log(`Avg Latency:           ${report.summary.avgLatencyMs} ms`);
  console.log(`Total Duration:        ${(report.summary.totalTimeMs / 1000).toFixed(2)}s`);
  console.log(`Report saved to:       ${outPath}`);

  const failures = report.results.filter((r) => !r.passed);
  if (failures.length > 0) {
    console.log('\nFailures:');
    for (const f of failures) {
      console.log(`  - Intent #${f.id} (${f.text}): ${f.violations.join('; ')}`);
    }
  }

  process.exit(failures.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Evaluation failed:', err);
  process.exit(1);
});
