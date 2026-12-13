import assert from 'node:assert/strict'
import { medSummary } from '../src/lib/meds.js'
const meds = (...n) => n.map((name, i) => ({ id: `m${i}`, name }))
// 13 medicines: the first 4 names, then "+ 9 more"
const thirteen = meds('Clopidogrel', 'Metoprolol', 'Lisinopril', 'Biotin', 'Metformin', 'Atorvastatin', 'Potassium', 'D3', 'Aspirin', 'Fish oil', 'Magnesium', 'Omeprazole', 'Melatonin')
assert.deepEqual(medSummary(thirteen), { count: 13, names: ['Clopidogrel', 'Metoprolol', 'Lisinopril', 'Biotin'], more: 9 })
assert.equal(thirteen.length, 13) // display only: the list is untouched
// 4 or fewer: every name, nothing more
assert.deepEqual(medSummary(meds('A', 'B', 'C', 'D')), { count: 4, names: ['A', 'B', 'C', 'D'], more: 0 })
assert.deepEqual(medSummary(meds('A')), { count: 1, names: ['A'], more: 0 })
// unnamed medicines still count toward "more"
assert.deepEqual(medSummary(meds('A', '', 'B', ' ', 'C', 'D', 'E')), { count: 7, names: ['A', 'B', 'C', 'D'], more: 3 })
// none named yet: just the count
assert.deepEqual(medSummary(meds('', '')), { count: 2, names: [], more: 0 })
assert.deepEqual(medSummary(undefined), { count: 0, names: [], more: 0 })
console.log('medsummary ok')
