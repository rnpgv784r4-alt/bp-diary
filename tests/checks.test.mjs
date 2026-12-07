import assert from 'node:assert/strict'
import { groupChecks, checkOf, checkAvg } from '../src/lib/checks.js'
const R=(id,ts,session,sys,dia,date='2026-12-07')=>({id,ts,date,session,sys,dia})
const rs=[R('a','2026-12-07T13:00:00Z','morning',132,84),R('b','2026-12-07T13:01:10Z','morning',124,80),
          R('c','2026-12-07T13:30:00Z','morning',150,90),R('d','2026-12-08T01:00:00Z','evening',120,78)]
const g=groupChecks(rs); assert.equal(g.length,3); assert.deepEqual([g[0].sys,g[0].dia],[128,82])
assert.equal(checkOf(rs,rs[1]).readings.length,2); assert.equal(checkOf(rs,rs[2]).readings.length,1)
assert.equal(checkAvg(rs,'sys'), Math.round((128+150+120)/3))
assert.equal(checkAvg([], 'sys'), null)
// different session within 10 min does not group
assert.equal(groupChecks([R('x','2026-12-07T20:59:00Z','morning',1,1),R('y','2026-12-07T21:01:00Z','evening',1,1)]).length,2)
// unsorted input
assert.equal(groupChecks([rs[1],rs[0]]).length,1)
console.log('checks tests passed')
