// Inspect a locally built mobile review bundle, not a native application.
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const dir = new URL('../dist/assets/', import.meta.url);
const names = readdirSync(dir).filter(name => name.endsWith('.css'));
assert.ok(names.length, 'No built stylesheets found');
const css = names.map(name => readFileSync(new URL(name, dir), 'utf8')).join('\n');
assert.ok(!/fonts\.(?:googleapis|gstatic)\.com/i.test(css), 'Mobile review must not request Google Fonts');
assert.ok(css.includes('BlinkMacSystemFont') && css.includes('Georgia'), 'Expected existing system-font fallbacks');
console.log('PASS: mobile-review CSS avoids remote Google Fonts and retains existing fallback stacks.');
console.log('Native installation, font layout, physical-device cold start and other network requirements are not verified.');
