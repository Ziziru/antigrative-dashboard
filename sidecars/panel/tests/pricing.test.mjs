import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const createPricing = createRequire(import.meta.url)('../../../compat/pricing.cjs');

test('merges versioned, unversioned and Orchestrator Gemini codenames into one model with pricing', () => {
  const pricing = createPricing();
  const rawModels = [
    'Gemini 4 Neon (High)',
    'Gemini 4 Neon (XHigh)',
    'Gemini Neon (High)',
    'gemini-4-neon-high',
    'gemini-neon-medium',
    'Orchestrator (Neon)',
    'Gemini 4 Hydrogen (High)',
    'Gemini Hydrogen (XHigh)',
    'Gemini 4 Carbon (Medium)',
    'Gemini Carbon (High)',
    'Orchestrator (Carbon)',
    'Gemini 4 Argon (High)',
    'Gemini Argon (Medium)',
    'Orchestrator (Argon)',
    'Gemini Argon Trial (High)',
  ];
  const aliases = pricing.buildShortAliases(rawModels);

  for (const raw of ['Gemini 4 Neon (High)', 'Gemini Neon (High)', 'gemini-4-neon-high', 'gemini-neon-medium', 'Orchestrator (Neon)']) {
    const parsed = pricing.parseModelTier(raw, aliases);
    assert.equal(parsed.key, 'gemini 4 neon', raw);
    assert.equal(parsed.name, 'Neon', raw);
    assert.equal(parsed.fullName, 'Gemini 4 Neon', raw);
    assert.deepEqual(pricing.modelPrice(parsed.key, '2026-12-20')?.base, [3, 0.15, 0, 15], raw);
  }

  for (const [raw, key, name, fullName] of [
    ['Gemini Hydrogen (XHigh)', 'gemini 4 hydrogen', 'Hydrogen', 'Gemini 4 Hydrogen'],
    ['Gemini Carbon (High)', 'gemini 4 carbon', 'Carbon', 'Gemini 4 Carbon'],
    ['Gemini Argon (Medium)', 'gemini 4 argon', 'Argon', 'Gemini 4 Argon'],
    ['Gemini Argon Trial (High)', 'gemini 4 argon trial', 'Argon Trial', 'Gemini 4 Argon Trial'],
  ]) {
    const parsed = pricing.parseModelTier(raw, aliases);
    assert.equal(parsed.key, key, raw);
    assert.equal(parsed.name, name, raw);
    assert.equal(parsed.fullName, fullName, raw);
  }
});

test('unversioned Gemini codenames alone still normalize and price via seed aliases', () => {
  const pricing = createPricing();
  const aliases = pricing.buildShortAliases(['Gemini Neon (High)', 'Orchestrator (Neon)']);
  for (const raw of ['Gemini Neon (High)', 'Orchestrator (Neon)']) {
    const parsed = pricing.parseModelTier(raw, aliases);
    assert.equal(parsed.key, 'gemini 4 neon');
    assert.equal(parsed.name, 'Neon');
    assert.equal(parsed.fullName, 'Gemini 4 Neon');
  }
  const direct = pricing.parseModelTier('Gemini Neon (High)');
  assert.equal(direct.key, 'gemini 4 neon');
  assert.equal(direct.name, 'Neon');
  assert.deepEqual(pricing.modelPrice('gemini neon', '2026-12-20')?.base, [3, 0.15, 0, 15]);
  assert.ok(pricing.requestCostUsd({ model: 'Gemini Neon (High)', uncached: 1e6, cacheRead: 0, cacheWrite: 0, output: 1e6 }, '2026-12-20') === 18);
});

test('supports Helium and future unversioned Gemini codenames while keeping generic tiers intact', () => {
  const pricing = createPricing();
  const rawModels = [
    'Gemini Helium (High)',
    'Gemini Helium (XHigh)',
    'Orchestrator (Helium)',
    'Gemini Krypton (High)',
    'Orchestrator (Krypton)',
    'Gemini Flash',
    'Gemini 3.8 Flash (High)',
    'Gemini Pro',
    'Gemini 2.5 Pro',
    'Gemini 3.5 Flash-Lite',
  ];
  const aliases = pricing.buildShortAliases(rawModels);

  for (const raw of ['Gemini Helium (High)', 'Gemini Helium (XHigh)', 'Orchestrator (Helium)']) {
    const parsed = pricing.parseModelTier(raw, aliases);
    assert.equal(parsed.key, 'gemini helium', raw);
    assert.equal(parsed.name, 'Helium', raw);
    assert.equal(parsed.fullName, 'Gemini Helium', raw);
  }
  assert.equal(pricing.quotaFamily('Helium'), 'gemini');
  assert.equal(pricing.quotaFamily('Gemini Helium (High)'), 'gemini');

  for (const raw of ['Gemini Krypton (High)', 'Orchestrator (Krypton)']) {
    const parsed = pricing.parseModelTier(raw, aliases);
    assert.equal(parsed.key, 'gemini krypton', raw);
    assert.equal(parsed.name, 'Krypton', raw);
    assert.equal(parsed.fullName, 'Gemini Krypton', raw);
  }

  for (const [raw, key, name] of [
    ['Gemini Flash', 'gemini flash', 'Gemini Flash'],
    ['Gemini 3.8 Flash (High)', 'gemini 3.8 flash', 'Gemini 3.8 Flash'],
    ['Gemini Pro', 'gemini pro', 'Gemini Pro'],
    ['Gemini 2.5 Pro', 'gemini 2.5 pro', 'Gemini 2.5 Pro'],
    ['Gemini 3.5 Flash-Lite', 'gemini 3.5 flash-lite', 'Gemini 3.5 Flash-Lite'],
  ]) {
    const parsed = pricing.parseModelTier(raw, aliases);
    assert.equal(parsed.key, key, raw);
    assert.equal(parsed.name, name, raw);
  }
});

test('keeps distinct full names when two numbered Gemini versions share a codename', () => {
  const pricing = createPricing();
  const aliases = pricing.buildShortAliases(['Gemini 4 Neon (High)', 'Gemini 5 Neon (High)', 'Gemini Neon (High)', 'Orchestrator (Neon)']);
  assert.deepEqual(pricing.parseModelTier('Gemini 4 Neon (High)', aliases).name, 'Gemini 4 Neon');
  assert.deepEqual(pricing.parseModelTier('Gemini 5 Neon (High)', aliases).name, 'Gemini 5 Neon');
  assert.deepEqual(pricing.parseModelTier('Gemini Neon (High)', aliases).name, 'Gemini Neon');
  assert.deepEqual(pricing.parseModelTier('Gemini Neon (High)', aliases).key, 'gemini neon');
  assert.deepEqual(pricing.parseModelTier('Orchestrator (Neon)', aliases).key, 'neon');

  const v5Only = pricing.buildShortAliases(['Gemini 5 Neon (High)', 'Gemini Neon (High)', 'Orchestrator (Neon)']);
  for (const raw of ['Gemini 5 Neon (High)', 'Gemini Neon (High)', 'Orchestrator (Neon)']) {
    const parsed = pricing.parseModelTier(raw, v5Only);
    assert.equal(parsed.key, 'gemini 5 neon', raw);
    assert.equal(parsed.name, 'Neon', raw);
    assert.equal(parsed.fullName, 'Gemini 5 Neon', raw);
  }
});

test('normalizes cross-vendor hyphen, word-order and date-stamp variants without splitting rows or losing pricing', () => {
  const pricing = createPricing();
  const cases = [
    [['GPT-5.4 (High)', 'GPT 5.4 (High)', 'gpt-5.4-high', 'gpt-5-4-high'], 'gpt 5.4', 'GPT 5.4'],
    [['GPT-5.4 Mini', 'gpt-5.4-mini'], 'gpt 5.4 mini', 'GPT 5.4 Mini'],
    [['GPT-5.4 Nano', 'gpt-5.4-nano'], 'gpt 5.4 nano', 'GPT 5.4 Nano'],
    [['GPT-4o', 'gpt-4o'], 'gpt 4o', 'GPT 4o'],
    [['GPT-4.1', 'gpt-4.1'], 'gpt 4.1', 'GPT 4.1'],
    [['GPT-OSS 120B (Medium)', 'gpt-oss-120b-medium'], 'gpt-oss 120b', 'GPT-OSS 120B'],
    [['o3-pro', 'O3-Pro', 'o3 Pro'], 'o3 pro', 'o3 Pro'],
    [['o4-mini', 'O4-Mini', 'o4 Mini'], 'o4 mini', 'o4 Mini'],
    [['Claude Opus 5.5 (High)', 'Claude 5.5 Opus (High)', 'claude-opus-5-5-20261101'], 'claude opus 5.5', 'Claude Opus 5.5'],
    [['Claude Sonnet 4.6 (Thinking)', 'Claude 4.6 Sonnet', 'claude-sonnet-4-6-20260514-thinking'], 'claude sonnet 4.6', 'Claude Sonnet 4.6'],
    [['Gemini 3.5 Flash-Lite', 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'], 'gemini 3.5 flash-lite', 'Gemini 3.5 Flash-Lite'],
  ];
  for (const [variants, expectedKey, expectedName] of cases) {
    for (const raw of variants) {
      const parsed = pricing.parseModelTier(raw);
      assert.equal(parsed.key, expectedKey, raw);
      assert.equal(parsed.name, expectedName, raw);
      assert.ok(pricing.modelPrice(parsed.key, '2026-12-20'), `expected price for ${raw} -> ${parsed.key}`);
    }
  }
});
