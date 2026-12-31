import React from 'react';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import ReviewPrototype from './ReviewPrototype.jsx';
const markup=renderToStaticMarkup(<ReviewPrototype/>);
for (const expected of ['Fictional review prototype','Case DEMO-014','Identity, authority and scope','External processor copies: Unknown','Category disposition','Prepare fictional review pack','No account data is retrieved or deleted']) {
  assert.ok(markup.includes(expected), 'missing '+expected);
}
assert.match(markup, /<button type="submit" disabled="" aria-describedby="issues"/);
assert.doesNotMatch(markup,/type="submit"[^>]*>Delete/);
console.log('render-only synthetic markup checks passed');
