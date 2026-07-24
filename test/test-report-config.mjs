import {
  createDefaultReportConfig,
  getReportTypeDefinitions,
  validateReportConfig,
  serializeReportConfig,
  deserializeReportConfig,
} from '../UI/src/services/reportService.ts';

console.log('=== Testing Report Domain Model & Configuration System ===\n');

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failedTests++;
  }
}

// ── 1. Report Type Definitions Test ──────────────────────────────────────────
console.log('1. Report Type Definitions Test');
const definitions = getReportTypeDefinitions();
assert(definitions.length === 5, 'Exports exactly 5 registered report type definitions');
const types = definitions.map((d) => d.type);
assert(types.includes('OVERALL_INVESTIGATION'), 'Supports OVERALL_INVESTIGATION');
assert(types.includes('INVESTIGATION_SUMMARY'), 'Supports INVESTIGATION_SUMMARY');
assert(types.includes('FORENSIC_FINDINGS'), 'Supports FORENSIC_FINDINGS');
assert(types.includes('ATTACK_ANALYSIS'), 'Supports ATTACK_ANALYSIS');
assert(types.includes('TIMELINE_ACTIVITY'), 'Supports TIMELINE_ACTIVITY');

// ── 2. Default Configuration Generation Test ────────────────────────────────
console.log('\n2. Default Configuration Generation Test');
const defaultConfig = createDefaultReportConfig('OVERALL_INVESTIGATION');
assert(defaultConfig.reportType === 'OVERALL_INVESTIGATION', 'Default reportType is OVERALL_INVESTIGATION');
assert(defaultConfig.format === 'MARKDOWN', 'Default format is MARKDOWN');
assert(defaultConfig.sections.EXECUTIVE_SUMMARY === true, 'OVERALL_INVESTIGATION enables EXECUTIVE_SUMMARY by default');
assert(defaultConfig.sections.EVIDENCE_INVENTORY === true, 'OVERALL_INVESTIGATION enables EVIDENCE_INVENTORY by default');
assert(defaultConfig.sections.DETAILED_FINDINGS === true, 'OVERALL_INVESTIGATION enables DETAILED_FINDINGS by default');

const summaryConfig = createDefaultReportConfig('INVESTIGATION_SUMMARY');
assert(summaryConfig.reportType === 'INVESTIGATION_SUMMARY', 'Generates INVESTIGATION_SUMMARY config');
assert(summaryConfig.sections.EXECUTIVE_SUMMARY === true, 'Summary report enables EXECUTIVE_SUMMARY');
assert(summaryConfig.sections.DETAILED_FINDINGS === false, 'Summary report disables DETAILED_FINDINGS by default');

// ── 3. Section Inclusion/Exclusion & Custom Overrides Test ───────────────────
console.log('\n3. Section Inclusion/Exclusion Test');
const customConfig = createDefaultReportConfig('FORENSIC_FINDINGS', {
  sections: {
    EXECUTIVE_SUMMARY: true,
    DETAILED_FINDINGS: false,
  },
  caseMetadata: {
    caseTitle: 'Test Case Title',
  },
});

assert(customConfig.sections.EXECUTIVE_SUMMARY === true, 'Successfully overrides EXECUTIVE_SUMMARY section to true');
assert(customConfig.sections.DETAILED_FINDINGS === false, 'Successfully overrides DETAILED_FINDINGS section to false');
assert(customConfig.caseMetadata.caseTitle === 'Test Case Title', 'Successfully applies custom case metadata');

// ── 4. Validation & Sanitization Test ────────────────────────────────────────
console.log('\n4. Validation & Incompatible Config Handling Test');
const validResult = validateReportConfig(customConfig);
assert(validResult.isValid === true, 'Valid config passes validation with 0 errors');

const invalidConfigNoTitle = {
  ...customConfig,
  title: '',
};
const invalidResult1 = validateReportConfig(invalidConfigNoTitle);
assert(invalidResult1.isValid === false, 'Detects empty title as invalid');
assert(invalidResult1.sanitized.title.length > 0, 'Sanitizes empty title back to default fallback title');

const invalidConfigNoSections = {
  ...customConfig,
  sections: {
    EXECUTIVE_SUMMARY: false,
    EVIDENCE_INVENTORY: false,
    KEY_STATISTICS: false,
    TEMPORAL_COVERAGE: false,
    ACTIVITY_CONCENTRATION: false,
    ATTACK_OVERVIEW: false,
    DETAILED_FINDINGS: false,
    CROSS_ARTIFACT_CORRELATIONS: false,
    ANALYST_NOTES_SUMMARY: false,
    UNRESOLVED_RECOMMENDATIONS: false,
    WORKFLOW_COMPLETENESS: false,
  },
};
const invalidResult2 = validateReportConfig(invalidConfigNoSections);
assert(invalidResult2.isValid === false, 'Detects 0 enabled sections as invalid');

// ── 5. Serialization & Deserialization Test ─────────────────────────────────
console.log('\n5. Serialization & Deserialization Test');
const jsonStr = serializeReportConfig(customConfig);
assert(typeof jsonStr === 'string' && jsonStr.length > 0, 'Serializes config to JSON string');

const restoredConfig = deserializeReportConfig(jsonStr);
assert(restoredConfig.reportType === customConfig.reportType, 'Deserialized config matches original reportType');
assert(restoredConfig.caseMetadata.caseTitle === 'Test Case Title', 'Deserialized config preserves case metadata');

const corruptedRestored = deserializeReportConfig('INVALID_JSON_STRING!!!');
assert(corruptedRestored.reportType === 'OVERALL_INVESTIGATION', 'Corrupted JSON gracefully falls back to default config');

// ── Test Summary ─────────────────────────────────────────────────────────────
console.log(`\n========================================`);
console.log(`Results: ${passedTests} passed, ${failedTests} failed`);
console.log(`========================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
