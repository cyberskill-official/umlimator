export function formatJson(result) {
  return JSON.stringify(
    {
      passed: result.passed,
      engine: result.engine,
      ...(result.packageName ? { packageName: result.packageName } : {}),
      summary: result.summary,
      violations: result.violations
    },
    null,
    2
  );
}

export function formatSarif(result, options = {}) {
  const artifactUri = options.artifactUri || 'model.json';
  const rulesSeen = new Map();
  for (const v of result.violations || []) {
    if (!rulesSeen.has(v.rule)) {
      rulesSeen.set(v.rule, {
        id: v.rule,
        name: v.rule,
        shortDescription: { text: `Umlimator enterprise policy rule: ${v.rule}` },
        defaultConfiguration: {
          level: v.severity === 'error' ? 'error' : v.severity === 'warning' ? 'warning' : 'note'
        }
      });
    }
  }

  const sarifResults = (result.violations || []).map(v => ({
    ruleId: v.rule,
    level: v.severity === 'error' ? 'error' : v.severity === 'warning' ? 'warning' : 'note',
    message: { text: v.message },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: artifactUri },
          region: { startLine: 1 }
        },
        logicalLocations: (v.targets || []).map(t => ({
          name: t.id || (Array.isArray(t.ids) ? t.ids.join(',') : 'target'),
          kind: t.type || 'element'
        }))
      }
    ]
  }));

  return JSON.stringify(
    {
      $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: '@cyberskill/umlimator-policy',
              version: '2026.12.1',
              rules: [...rulesSeen.values()]
            }
          },
          results: sarifResults
        }
      ]
    },
    null,
    2
  );
}

export function formatMarkdown(result) {
  const status = result.passed ? 'PASS' : 'FAIL';
  const s = result.summary || { total: 0, errors: 0, warnings: 0, info: 0, evaluatedRules: [] };
  const lines = [
    `## Umlimator Policy Gate: **${status}**`,
    '',
    `- **Engine**: \`${result.engine || 'builtin-js'}\``,
    `- **Evaluated Rules**: ${(s.evaluatedRules || []).length}`,
    `- **Findings**: ${s.total} (${s.errors} errors, ${s.warnings} warnings, ${s.info || 0} info)`,
    ''
  ];

  if (!result.violations || result.violations.length === 0) {
    lines.push('All architectural policy checks passed with zero violations.');
    return lines.join('\n');
  }

  lines.push('| Severity | Rule | Message | Targets |');
  lines.push('|---|---|---|---|');
  for (const v of result.violations) {
    const targets = (v.targets || [])
      .map(t => (t.id ? `${t.type}:${t.id}` : Array.isArray(t.ids) ? `${t.type}:${t.ids.join(',')}` : t.type))
      .join(', ');
    const msg = String(v.message || '').replace(/\|/g, '\\|');
    lines.push(`| ${v.severity} | \`${v.rule}\` | ${msg} | ${targets || '-'} |`);
  }
  return lines.join('\n');
}
