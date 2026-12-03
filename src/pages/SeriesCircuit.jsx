import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import ReleaseGate from '@/components/operations/ReleaseGate';
import { useAuth } from '@/lib/AuthContext';
import { circuitPath, seriesReadings } from '@/lib/series-circuit';
import { CAPS_PHYSICAL_SCIENCES_URL } from '@/lib/stem-lab';

const predictions = ['It will halve', 'It will double', 'It will stay the same'];
const field = 'block mt-1 w-full min-h-11 rounded-md border bg-background px-3';
const number = value => Number(value.toFixed(3));

function Experiment() {
  const { user } = useAuth();
  const [volts, setVolts] = useState(6);
  const [ohms, setOhms] = useState(10);
  const [prediction, setPrediction] = useState('');
  const [tested, setTested] = useState(false);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const [explanation, setExplanation] = useState('');
  const before = seriesReadings(volts, ohms, 1);
  const after = seriesReadings(volts, ohms, 2);
  const live = tested ? after : before;
  const tutor = ['student_tutor', 'sace_tutor', 'tutor'].includes(user?.role);
  function reset() {
    setTested(false);
    setPrediction('');
    setAnswer('');
    setExplanation('');
    setChecked(false);
  }
  function downloadTrial() {
    const lines = [
      'SmartBridge FET · Grade 10 series circuit investigation',
      'Prediction: ' + prediction,
      'Battery: ' + volts + ' V. Each resistor: ' + ohms + ' Ω.',
      'One resistor: ' + number(before.current) + ' A, ' + number(before.drop) + ' V across the resistor.',
      'Two in series: ' + number(after.current) + ' A, ' + number(after.drop) + ' V across each resistor.',
      'My explanation: ' + explanation.trim(),
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SmartBridge-series-circuit-trial.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 pb-24">
    <Link to="/stem-lab" className="text-primary underline">Virtual STEM Lab</Link>
    <header><p className="text-sm text-muted-foreground">Grade 10 · Physical Sciences</p>
      <h1 className="mt-1 text-3xl font-bold">Series circuit lab</h1>
      <p className="mt-2">What happens to the current when you add an identical resistor? Keep the battery voltage constant and test your prediction.</p></header>
    <section className="rounded-2xl bg-slate-900 p-4 text-white sm:p-6">
      <h2 className="font-semibold">Circuit bench</h2>
      <svg viewBox="0 0 360 154" role="img" aria-label={`Closed series circuit with a ${volts} volt battery, an ammeter and ${tested ? 'two resistors' : 'one resistor'}.`} className="mx-auto w-full max-w-xl">
        <g fill="none" stroke="#67e8f9" strokeWidth="3"><path d="M65 83 V35 H120 M160 35 H208 M248 35 H300 V123 H202 M166 123 H65 V91"/>
          <path d="M50 83 H80 M57 91 H73"/><rect x="120" y="27" width="40" height="16" />
          {tested ? <rect x="208" y="27" width="40" height="16"/> : <path d="M208 35 H248"/>}
          <circle cx="184" cy="123" r="18"/></g>
        <g fill="white" fontSize="14" textAnchor="middle"><text x="140" y="19">{ohms} Ω</text>{tested && <text x="228" y="19">{ohms} Ω</text>}
          <text x="35" y="92">{volts} V</text><text x="184" y="128">A</text></g>
      </svg>
      <p role="status" className="text-center text-xl font-semibold">Ammeter · {number(live.current)} A</p>
      <p className="mt-2 text-center text-sm">Total resistance {live.totalResistance} Ω · Voltage across each resistor {number(live.drop)} V</p>
    </section>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Battery voltage<select className={field} disabled={tested} value={volts} onChange={e => {setVolts(Number(e.target.value)); reset();}}>{[3,6,9,12].map(v => <option key={v} value={v}>{v} V</option>)}</select></label>
      <label>Resistance per resistor<select className={field} disabled={tested} value={ohms} onChange={e => {setOhms(Number(e.target.value)); reset();}}>{[5,10,20,30].map(r => <option key={r} value={r}>{r} Ω</option>)}</select></label>
    </div>
    <section className="space-y-3 rounded-xl border p-4"><h2 className="text-xl font-semibold">Predict and test</h2>
      <label className="block">What will happen to the current?<select className={field} disabled={tested} value={prediction} onChange={e => setPrediction(e.target.value)}><option value="">Choose your prediction</option>{predictions.map(p => <option key={p}>{p}</option>)}</select></label>
      {!tested && <Button disabled={!prediction} onClick={() => setTested(true)}>Add second resistor</Button>}
      {tested && <div aria-live="polite" className="space-y-2"><p><strong>{prediction === predictions[0] ? 'Your prediction matches the meter.' : 'Compare your prediction with the meter.'}</strong></p>
        <p>The current went from {number(before.current)} A to {number(after.current)} A. The battery stayed at {volts} V while the total resistance doubled from {ohms} Ω to {after.totalResistance} Ω.</p>
        <label className="block">Which resistor carries more current?<select className={field} value={answer} onChange={e => {setAnswer(e.target.value); setChecked(false);}}><option value="">Choose an answer</option>{['The first','The second','Both carry the same current'].map(a => <option key={a}>{a}</option>)}</select></label>
        <Button disabled={!answer} onClick={() => setChecked(true)}>Check answer</Button>
        {checked && <p>{answer === 'Both carry the same current' ? 'Correct.' : 'Trace the single path around the circuit.'} Both resistors carry {number(after.current)} A. Each has a voltage drop of {number(after.drop)} V.</p>}
        <label className="block">Explain your result using the meter readings
          <textarea maxLength={2000} className={field} value={explanation} onChange={e => setExplanation(e.target.value)} />
        </label>
        <Button variant="outline" onClick={downloadTrial}>Download my trial</Button>
        <p className="text-sm text-muted-foreground">Keep a copy before starting another trial.</p>
        <Button variant="outline" className="block" onClick={reset}>Start another trial</Button></div>}
    </section>
    {tutor && <Link className="inline-block font-semibold text-primary underline" to="/assessments?template=series-circuit">Set this circuit quiz for a learner</Link>}
    <p className="text-sm text-muted-foreground">Practice answers stay on this page. For a tutor-assigned quiz, record your readings in the Assessment Centre. This model assumes an ideal battery, identical ohmic resistors and negligible wire resistance.</p>
    <a className="text-sm underline" href={CAPS_PHYSICAL_SCIENCES_URL + '#page=49'} target="_blank" rel="noreferrer">DBE Physical Sciences CAPS · Grade 10 series circuits</a>
  </main>;
}

const missions = [
  { volts: 6, target: 0.15 },
  { volts: 9, target: 0.45 },
  { volts: 12, target: 0.2 },
];

function CurrentChallenge() {
  const [round, setRound] = useState(0);
  const [choice, setChoice] = useState(null);
  const [trials, setTrials] = useState([]);
  const attempt = trials.at(-1) ?? null;
  const { volts, target } = missions[round];
  const reading = attempt === null ? null : seriesReadings(volts, attempt, 2);
  const solved = reading?.current === target;
  function advance() {
    setChoice(null);
    setTrials([]);
    setRound((round + 1) % missions.length);
  }
  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-6 pb-24">
    <Link to="/stem-lab" className="text-primary underline">Virtual STEM Lab</Link>
    <header><p className="text-sm text-muted-foreground">Grade 10 · Physical Sciences · Challenge {round + 1} of {missions.length}</p>
      <h1 className="mt-1 text-3xl font-bold">Can you hit the target current?</h1>
      <p className="mt-2">Your battery supplies {volts} V. Connect two identical resistors in series so the ammeter reads {target} A.</p>
    </header>
    <section className="rounded-2xl bg-slate-900 p-5 text-white">
      <h2 className="text-sm">Last tested circuit{attempt !== null && ` · two ${attempt} Ω resistors`}</h2>
      <p className="my-2 text-3xl font-semibold">{reading ? number(reading.current) + ' A' : 'Awaiting test'}</p>
      <p>Target · {target} A</p>
    </section>
    <fieldset disabled={solved}><legend className="mb-2 font-semibold">Choose the resistance of each resistor</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[5, 10, 20, 30].map(r =>
        <label key={r} className="flex min-h-11 items-center gap-2 rounded-lg border px-3">
          <input type="radio" name="resistance" checked={choice === r} onChange={() => setChoice(r)} />{r} Ω
        </label>)}</div>
    </fieldset>
    {!solved && <Button disabled={choice === null || choice === attempt} onClick={() => setTrials(previous => [...previous.filter(r => r !== choice), choice])}>Test my circuit</Button>}
    <p role="status">{reading && (solved
      ? `Target reached. The two resistors add up to ${reading.totalResistance} Ω. Dividing ${volts} V by that resistance gives ${target} A.`
      : `You measured ${number(reading.current)} A. Try a ${reading.current > target ? 'larger' : 'smaller'} resistance to move the current ${reading.current > target ? 'down' : 'up'} towards the target.`)}</p>
    {trials.length > 0 && <table className="w-full text-left text-sm">
      <caption className="mb-2 text-left font-semibold">Your readings this round</caption>
      <thead><tr><th scope="col">Each resistor</th><th scope="col">Total resistance</th><th scope="col">Current</th></tr></thead>
      <tbody>{trials.map(r => {
        const result = seriesReadings(volts, r, 2);
        return <tr key={r} className="border-t"><td className="py-2">{r} Ω</td><td>{result.totalResistance} Ω</td><td>{number(result.current)} A</td></tr>;
      })}</tbody>
    </table>}
    {solved && <Button onClick={advance}>{round === missions.length - 1 ? 'Play again' : 'Next challenge'}</Button>}
    <Link className="block text-primary underline" to={circuitPath}>Explore the circuit bench</Link>
  </main>;
}

export default function SeriesCircuit({ challenge = false }) {
  return <ReleaseGate feature="simulations">{challenge ? <CurrentChallenge /> : <Experiment />}</ReleaseGate>;
}
