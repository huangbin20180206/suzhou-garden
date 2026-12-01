import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const src = fs.readFileSync("src/04-buildings.js","utf8");
test("corridor has deck, footings and material reuse", ()=>{
  assert.match(src,/name:'corridorDeck'/);
  assert.match(src,/MAT\.paving/);
  assert.match(src,/name:'corridorFooting'/);
  assert.match(src,/name:'corridorColumnBase'/);
  assert.match(src,/groundHeight\(w\.x, w\.z\)/);
  assert.match(src,/deckTop \+ colH \/ 2/);
});
