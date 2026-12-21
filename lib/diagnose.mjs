export function diagnose(logs) {
  const text = String(logs).slice(-200_000);
  const evidence = text.split(/\r?\n/).filter(line => /npm error|error:|failed|EUSAGE|Missing:|not in sync/i.test(line)).slice(0, 12);
  if (/npm ci/i.test(text) && /(EUSAGE|package-lock\.json.*(?:not in sync|out of sync)|Missing: .*from lock file)/is.test(text)) {
    return { kind: 'lockfile-mismatch', confidence: 'high', summary: 'npm ci rejected a package-lock.json that does not match package.json.', evidence, recommendation: 'Regenerate package-lock.json with npm install --package-lock-only; verify with npm ci and tests.' };
  }
  return { kind: 'unknown', confidence: 'low', summary: 'The failed job needs a human investigation.', evidence, recommendation: 'Review the linked job and its complete logs. No automatic change was attempted.' };
}
