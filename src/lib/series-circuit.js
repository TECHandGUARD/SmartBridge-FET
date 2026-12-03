export const circuitPath = '/stem-lab/series-circuits';
export const circuitInstructions = `Open the SmartBridge series circuit lab (${circuitPath}). Predict what adding an identical series resistor will do, test it, then use your readings to answer the questions.`;
export const circuitPrompts = [
  'What did you predict? Record the battery voltage, each resistance, and the current before and after adding the second resistor.',
  'Compare the current through both resistors and the voltage across each. Use your readings to explain how the voltages relate to the battery voltage.',
  'At the same battery voltage, explain why doubling the total resistance changed the current.'
];

export function seriesReadings(volts, ohms, count) {
  const totalResistance = ohms * count;
  return { totalResistance, current: volts / totalResistance, drop: volts / count };
}
