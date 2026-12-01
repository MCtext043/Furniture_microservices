import test from 'node:test';
import assert from 'node:assert/strict';
import { canEmbedAppliance, findEmbeddableHost } from './EmbeddedAppliance.js';
import { migrateLegacyObject, toLegacyObject } from '../persistence/migrations.js';

const oven = { type: 'appliance_oven', name: 'Духовой шкаф', width: 600, depth: 560, height: 600, x: 1000, z: 1200 };
const cabinet = { id: 'cabinet', type: 'cabinet', section: 'kitchen', width: 600, depth: 560, height: 850, x: 1000, z: 1200, rotationY: 0 };

test('oven fits a kitchen cabinet and snaps to the cabinet footprint', () => {
  assert.equal(canEmbedAppliance(oven, cabinet), true);
  assert.equal(findEmbeddableHost(oven, [cabinet])?.id, cabinet.id);
  assert.equal(findEmbeddableHost({ ...oven, x: 2000 }, [cabinet]), null);
});

test('rejects incompatible, undersized, and occupied cabinets', () => {
  assert.equal(canEmbedAppliance(oven, { ...cabinet, width: 500 }), false);
  assert.equal(canEmbedAppliance(oven, { ...cabinet, embeddedAppliance: oven }), false);
  assert.equal(canEmbedAppliance({ ...oven, type: 'appliance_fridge', height: 2000 }, cabinet), false);
  assert.equal(canEmbedAppliance(oven, { ...cabinet, section: 'living' }), false);
  assert.equal(canEmbedAppliance({ ...oven, type: 'appliance_dishwasher', height: 820 }, cabinet), true);
  assert.equal(canEmbedAppliance({ ...oven, type: 'appliance_fridge', height: 2000, depth: 650 }, { ...cabinet, type: 'wardrobe', height: 2200, depth: 650 }), true);
});

test('embedded appliance survives scene migration', () => {
  const saved = { ...cabinet, embeddedAppliance: { type: oven.type, width: oven.width, depth: oven.depth, height: oven.height } };
  assert.deepEqual(toLegacyObject(migrateLegacyObject(saved)).embeddedAppliance, saved.embeddedAppliance);
});
