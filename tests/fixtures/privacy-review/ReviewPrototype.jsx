import React, { useState, useRef, useEffect } from 'react';
import { categories, caseRef, newReview, prepareReview, reviewIssues } from './model.mjs';

const controls = [
  ['identity','Verify fictional requester identity'],
  ['authority','Verify fictional requester or guardian authority'],
  ['inventory','Review complete fictional category inventory'],
  ['holdResolved','Confirm the fictional hold / obligations review is resolved'],
  ['communication','Review disclosure and closure communication plan'],
];
export default function ReviewPrototype() {
  const [state,setState] = useState(newReview);
  const [receipt,setReceipt] = useState(null);
  const titleRef = useRef(null);
  const caseHeadingRef = useRef(null);
  useEffect(() => { if(receipt) titleRef.current?.focus(); }, [receipt]);
  const set = (key, value) => setState(previous => ({ ...previous, [key]: value }));
  const decision = (id,key,value) => setState(previous => ({ ...previous, decisions: {
    ...previous.decisions, [id]: { ...previous.decisions[id], [key]: value },
  }}));
  const issues = reviewIssues(state);
  const reset = () => {setState(newReview()); setReceipt(null); caseHeadingRef.current?.focus();};
  return (
    <main className="mx-auto max-w-3xl p-4 space-y-5 text-foreground bg-background">
      <h1 className="text-2xl font-bold">Privacy and account requests</h1>
      <p role="status" className="border rounded-md p-3">Fictional review prototype. No account data is retrieved or deleted. No production integration.</p>
      <section aria-labelledby="case"><h2 ref={caseHeadingRef} tabIndex={-1} id="case" className="font-semibold">Case {caseRef}</h2>
      <p>Fictional account closure request · {receipt ? 'Awaiting separate fulfilment' : 'Review in progress'}</p></section>
      {receipt ? <section aria-labelledby="receipt">
        <h2 ref={titleRef} tabIndex={-1} id="receipt" className="text-xl font-bold">Review pack prepared</h2>
        <p>Case {receipt.caseRef}, review revision {receipt.revision}.</p>
        <p>Awaits a distinct authorized fulfilment and independent verification. This is a fictional review receipt, not a deletion receipt. No data or account has been changed.</p>
        <button className="min-h-11 border rounded p-3 mt-4" type="button" onClick={reset}>Start a new fictional review</button>
      </section> :
      <form onSubmit={event => { event.preventDefault(); const result = prepareReview(state); if (result.receipt) setReceipt(result.receipt); }} className="space-y-5">
      <fieldset className="min-w-0 border rounded-md p-3 space-y-2"><legend className="font-semibold">1. Identity, authority and scope</legend>
        {controls.map(([key,label]) => <label key={key} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={state[key]} onChange={e=>set(key,e.target.checked)}/><span>{label}</span></label>)}
      </fieldset>
      <fieldset className="min-w-0 border rounded-md p-3 space-y-4"><legend className="font-semibold">2. Category disposition</legend>
        <p>Illustrative indicators, not a verified inventory. Unknown is distinct from zero.</p>
        {categories.map(({id,label,count}) => <section key={id} aria-label={label} className="min-w-0 border rounded-md p-3 space-y-2">
          <h3 className="font-semibold">{label}: {count === null ? 'Unknown' : count + ' example records'}</h3>
          {count === null && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={state.decisions[id].unknownResolved} onChange={e=>decision(id,'unknownResolved',e.target.checked)}/>Simulate reconciliation of unknown indicator</label>}
          <label className="block" htmlFor={id+'-selection'}>Disposition for {label}</label>
          <select className="w-full min-w-0 max-w-full min-h-11 border rounded p-2 bg-background" id={id+'-selection'} value={state.decisions[id].disposition} onChange={e=>decision(id,'disposition',e.target.value)}>
            <option value="follow-up">Follow-up required</option><option value="eligible">Eligible for separate fulfilment review</option><option value="retained">Justified limited retention</option>
          </select>
          <label htmlFor={id+'-note'} className="block">Fictional evidence / policy basis, accountable role and review date</label>
          <textarea className="w-full min-h-20 border rounded p-2 bg-background" id={id+'-note'} value={state.decisions[id].reviewNote} onChange={e=>decision(id,'reviewNote',e.target.value)} />
        </section>)}
      </fieldset>
      <fieldset className="min-w-0 border rounded-md p-3 space-y-3"><legend className="font-semibold">3. Confirm review pack</legend>
        <p>Actual deletion can be irreversible. This confirmation only prepares a fictional review pack. It does not authorize execution or change payments.</p>
        <label htmlFor="reason">Review purpose (fictional only)</label>
        <textarea id="reason" className="w-full min-h-20 border rounded p-2 bg-background" value={state.reason} onChange={e=>set('reason',e.target.value)}/>
        <label htmlFor="confirm">Enter fictional case reference {caseRef}</label>
        <input id="confirm" className="block w-full min-h-11 border rounded p-2 bg-background" value={state.confirmedRef} onChange={e=>set('confirmedRef',e.target.value)}/>
        <p id="issues" role="status">{issues.length ? issues.length + ' review requirements outstanding.' : 'Review requirements complete for this fictional model.'}</p>
        {issues.length > 0 && <details><summary className="min-h-11">View outstanding requirements</summary><ul className="list-disc ml-5">{issues.map(v=><li key={v}>{v}</li>)}</ul></details>}
        <button type="submit" disabled={issues.length > 0} aria-describedby="issues" className="min-h-11 border rounded p-3 disabled:opacity-50">Prepare fictional review pack</button>
        <button type="button" onClick={reset} className="min-h-11 border rounded p-3 mt-2 sm:ml-2">Cancel / reset</button>
      </fieldset>
      </form>}
    </main>);
}
