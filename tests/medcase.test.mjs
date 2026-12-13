import assert from 'node:assert/strict'
import { normalCase, normalMed, medsOf, cleanMed, medSummary, sameMedSig } from '../src/lib/meds.js'
// same as medSig in medReview.js (that file needs React)
const medSig = (meds) => meds.map((m) => `${m.name || ''} ${m.strength || ''}`.trim().toLowerCase()).filter(Boolean).sort().join('; ')
// Pill-bottle capitals become normal case (Lee, Dec 13)
assert.equal(normalCase('CLOPIDOGREL TABLETS 75MG'), 'Clopidogrel tablets 75 mg')
assert.equal(normalCase('METOPROLOL TART'), 'Metoprolol tart')
assert.equal(normalCase('METFORMIN ER'), 'Metformin ER')
assert.equal(normalCase('POTASSIUM CHLORIDE ER 20MEQ'), 'Potassium chloride ER 20 mEq')
assert.equal(normalCase('LOSARTAN-HCTZ 50-12.5MG'), 'Losartan-HCTZ 50-12.5 mg')
assert.equal(normalCase('DILTIAZEM HCL ER 120 MG'), 'Diltiazem HCl ER 120 mg')
assert.equal(normalCase('VITAMIN D3 1000 IU'), 'Vitamin D3 1000 IU')
assert.equal(normalCase('TAKE 1 TABLET BY MOUTH DAILY. DO NOT CRUSH'), 'Take 1 tablet by mouth daily. Do not crush')
assert.equal(normalCase('75MG'), '75 mg')
// Typed in normal or mixed case: never touched
for (const s of ['Lisinopril', 'Biotin', 'iron', 'Eliquis 5 mg', 'Metformin ER', 'B12', '', 'D']) assert.equal(normalCase(s), s)
// The list shows and saves in normal case; nothing else changes
const raw = { settings: { meds: [{ id: 'a', name: 'CLOPIDOGREL TABLETS', strength: '75MG', directions: 'TAKE 1 TABLET DAILY', prescriber: 'DR. SMITH' }, { id: 'b', name: 'Lisinopril', strength: '10 mg' }] } }
const shown = medsOf(raw.settings)
assert.equal(shown[0].name, 'Clopidogrel tablets'); assert.equal(shown[0].strength, '75 mg'); assert.equal(shown[0].directions, 'Take 1 tablet daily')
assert.equal(shown[0].prescriber, 'DR. SMITH') // only name, strength and directions
assert.equal(shown[1], raw.settings.meds[1]) // untouched object when nothing changes
assert.equal(raw.settings.meds[0].name, 'CLOPIDOGREL TABLETS') // the stored list itself is not mutated
assert.equal(cleanMed(raw.settings.meds[0]).name, 'Clopidogrel tablets')
assert.equal(normalMed(null), null)
assert.deepEqual(medSummary(shown).names, ['Clopidogrel tablets', 'Lisinopril'])
// Normal case never counts as a medicine change for the Meals review
assert.ok(sameMedSig(medSig(raw.settings.meds), medSig(shown)))
assert.ok(!sameMedSig(medSig(raw.settings.meds), medSig([{ name: 'Aspirin' }])))
assert.equal(medsOf(raw.settings), shown) // same array for the same stored list
console.log('medcase ok')
