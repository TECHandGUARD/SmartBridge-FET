import test from 'node:test';
import assert from 'node:assert/strict';
import { seriesReadings } from '../src/lib/series-circuit.js';

test('identical series resistors halve current and divide the battery voltage equally', () => {
  for (const voltage of [3, 6, 9, 12]) {
    for (const resistance of [5, 10, 20, 30]) {
      const one = seriesReadings(voltage, resistance, 1);
      const two = seriesReadings(voltage, resistance, 2);
      assert.equal(one.current, voltage / resistance);
      assert.equal(two.current, one.current / 2);
      assert.equal(two.drop * 2, voltage);
      assert.equal(two.totalResistance, 2 * resistance);
    }
  }
});
