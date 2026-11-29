// Tiny in-browser test harness. Results land in the page and in window.__testResults.
const tests = [];

export function test(name, fn) {
  tests.push({ name, fn });
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((acc, k) => {
      acc[k] = canonical(value[k]);
      return acc;
    }, {});
  }
  return value;
}

export function eq(actual, expected, msg) {
  const a = JSON.stringify(canonical(actual));
  const e = JSON.stringify(canonical(expected));
  if (a !== e) throw new Error(`${msg ? msg + ': ' : ''}expected ${e}, got ${a}`);
}

export function ok(cond, msg) {
  if (!cond) throw new Error(msg || 'expected truthy');
}

export function throws(fn, msgSubstring) {
  try {
    fn();
  } catch (err) {
    if (msgSubstring && !String(err && err.message).includes(msgSubstring)) {
      throw new Error(`expected error containing "${msgSubstring}", got "${err && err.message}"`);
    }
    return;
  }
  throw new Error(`expected function to throw "${msgSubstring}"`);
}

export async function rejects(promiseFn, msgSubstring) {
  try {
    await promiseFn();
  } catch (err) {
    if (msgSubstring && !String(err && err.message).includes(msgSubstring)) {
      throw new Error(`expected rejection containing "${msgSubstring}", got "${err && err.message}"`);
    }
    return;
  }
  throw new Error(`expected promise to reject with "${msgSubstring}"`);
}

export async function run() {
  const results = { passed: 0, failed: 0, failures: [] };
  const list = document.getElementById('results');
  for (const t of tests) {
    const li = document.createElement('li');
    try {
      await t.fn();
      results.passed++;
      li.textContent = `PASS ${t.name}`;
      li.className = 'pass';
    } catch (err) {
      results.failed++;
      results.failures.push({ name: t.name, message: String(err && err.message) });
      li.textContent = `FAIL ${t.name}: ${err && err.message}`;
      li.className = 'fail';
    }
    list.appendChild(li);
  }
  window.__testResults = results;
  const summary = document.getElementById('summary');
  summary.textContent = `RESULT passed=${results.passed} failed=${results.failed}`;
  summary.dataset.done = 'true';
}

export function reportLoadError(err) {
  const summary = document.getElementById('summary');
  summary.textContent = `RESULT passed=0 failed=1 load-error: ${err && err.message}`;
  summary.dataset.done = 'true';
  window.__testResults = { passed: 0, failed: 1, failures: [{ name: 'load', message: String(err && err.message) }] };
}
