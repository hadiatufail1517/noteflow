const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const testDir = path.join(__dirname, '..', 'test');
const testFiles = fs.readdirSync(testDir).filter(file => file.endsWith('.test.js')).map(file => path.join(testDir, file));
const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...testFiles], { encoding: 'utf8' });
const output = `${result.stdout || ''}${result.stderr || ''}`;
const cases = [];
let current;
for (const line of output.split(/\r?\n/)) {
  const start = line.match(/^# Subtest: (.+)$/);
  if (start) current = { name: start[1], failure: '' };
  const failed = line.match(/^not ok \d+ - (.+)$/);
  if (failed) {
    current ||= { name: failed[1], failure: '' };
    current.failure = output;
    cases.push(current);
    current = undefined;
  } else if (/^ok \d+ - /.test(line)) {
    current ||= { name: line.replace(/^ok \d+ - /, ''), failure: '' };
    cases.push(current);
    current = undefined;
  }
}
if (current) cases.push(current);
const failures = cases.filter(test => test.failure).length;
const xmlEscape = value => String(value).replace(/[<>&"']/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]);
const body = cases.map(test => `<testcase classname="noteflow.backend" name="${xmlEscape(test.name)}">${test.failure ? `<failure message="test failed">${xmlEscape(test.failure)}</failure>` : ''}</testcase>`).join('');
const report = `<?xml version="1.0" encoding="UTF-8"?><testsuite name="noteflow backend" tests="${cases.length}" failures="${failures}">${body}</testsuite>`;
const reportPath = path.join(__dirname, '..', 'reports', 'unit', 'results.xml');
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, report);
process.stdout.write(output);
process.exit(result.status ?? 1);
