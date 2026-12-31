export const categories = [
  { id: 'account', label: 'Account and profile', count: 1 },
  { id: 'education', label: 'Education and consent records', count: 4 },
  { id: 'relationships', label: 'Linked relationships', count: 2 },
  { id: 'community', label: 'Shared discussions and media', count: 3 },
  { id: 'files', label: 'Private files and their metadata', count: 2 },
  { id: 'processors', label: 'External processor copies', count: null },
  { id: 'obligations', label: 'Protected obligations and retention', count: 1 },
];
export const caseRef = 'DEMO-014';
export const newReview = () => ({
  identity: false, authority: false, inventory: false, communication: false,
  holdResolved: false, revision: 1, confirmedRef: '', reason: '',
  decisions: Object.fromEntries(categories.map(({id}) => [id, { disposition: 'follow-up', reviewNote: '', unknownResolved: false }])),
});
export function reviewIssues(state) {
  const issues = [];
  if (!state.identity || !state.authority) issues.push('Identity and authority require verification.');
  if (!state.inventory) issues.push('Inventory scope is incomplete.');
  if (!state.holdResolved) issues.push('A retention or obligation review is still open.');
  if (!state.communication) issues.push('A closure communication plan is missing.');
  for (const {id,label,count} of categories) {
    const decision = state.decisions[id];
    if (count === null && !decision?.unknownResolved) issues.push(label + ': unknown indicator not reconciled.');
    if (!decision || !['eligible', 'retained'].includes(decision.disposition)) issues.push(label + ': follow-up required.');
    else if (decision.reviewNote.trim().length < 10) issues.push(label + ': document the review evidence (fictional only).');
  }
  if (state.reason.trim().length < 10) issues.push('Document review reason.');
  if (state.confirmedRef !== caseRef) issues.push('Confirm the fictional case reference.');
  return issues;
}
export function prepareReview(state) {
  const issues = reviewIssues(state);
  return issues.length ? { status: 'reviewing', issues } : {
    status: 'awaiting-separate-fulfilment', issues: [],
    receipt: { caseRef, revision: state.revision, outcome: 'Review pack prepared', executionAuthorized: false },
  };
}
