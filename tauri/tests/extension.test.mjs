import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractExtensionId,
  formatBytes,
  formatPercent,
  parseExtensionInputs,
} from '../utils/extension.ts';

const extensionId = 'iikmkjmpaadaobahmlepeloendndfphd';

test('extractExtensionId accepts a direct ID and normalizes case', () => {
  assert.equal(extractExtensionId(extensionId.toUpperCase()), extensionId);
});

test('extractExtensionId accepts an Edge store URL', () => {
  assert.equal(
    extractExtensionId(
      `https://microsoftedge.microsoft.com/addons/detail/edge-crx-downloader/${extensionId}?hl=zh-CN`,
    ),
    extensionId,
  );
});

test('extractExtensionId rejects a URL with a different host', () => {
  assert.equal(
    extractExtensionId(
      `https://evil.example/microsoftedge.microsoft.com/addons/detail/name/${extensionId}`,
    ),
    null,
  );
});

test('parseExtensionInputs preserves source line numbers and skips blanks', () => {
  assert.deepEqual(parseExtensionInputs(` ${extensionId} \n\n invalid `), [
    { lineNumber: 1, value: extensionId },
    { lineNumber: 3, value: 'invalid' },
  ]);
});

test('formatBytes and formatPercent produce stable display values', () => {
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(Number.POSITIVE_INFINITY), '0 B');
  assert.equal(formatPercent(1, 100), '1.0%');
  assert.equal(formatPercent(200, 100), '100%');
});
