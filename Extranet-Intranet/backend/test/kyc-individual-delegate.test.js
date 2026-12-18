import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { query } from '../src/config/database.js'
import { REQUIRED_DOCUMENTS, requiredDocuments, runAutoValidation } from '../src/services/kyc.service.js'

describe('KYC for an individual delegate (personal DNI/NIE)', () => {
  it('asks a person acting as delegate only for their ID and the signed delegation letter', () => {
    assert.deepEqual(requiredDocuments({ org_type: 'DELEGATION_NODE', country: 'ESP', tax_id: '12345678Z' }), ['DIRECTOR_ID', 'LEGAL_REPRESENTATION'])
    assert.deepEqual(requiredDocuments({ org_type: 'DELEGATION_NODE', country: 'ESP', tax_id: 'X1234567L' }), ['DIRECTOR_ID', 'LEGAL_REPRESENTATION'])
  })

  it('keeps all three company documents for companies and for every other type', () => {
    assert.deepEqual(requiredDocuments({ org_type: 'DELEGATION_NODE', country: 'ESP', tax_id: 'B12345678' }), REQUIRED_DOCUMENTS)
    assert.deepEqual(requiredDocuments({ org_type: 'CLIENT', country: 'ESP', tax_id: '12345678Z' }), REQUIRED_DOCUMENTS)
    assert.deepEqual(requiredDocuments({ org_type: 'DELEGATION_NODE', country: 'IND', tax_id: 'ABCDE1234F' }), REQUIRED_DOCUMENTS)
  })

  it('passes automatic validation with the two documents, and fails without them', async () => {
    const { rows } = await query(
      `INSERT INTO organizations (legal_name, org_type, tax_id, country, region_corridor, verification_status, onboarding_stage)
       VALUES ($1, 'DELEGATION_NODE', '12345678Z', 'ESP', 'SPAIN_EU', 'PENDING', 3) RETURNING org_id`,
      [`Delegate Test ${Date.now()}`],
    )
    const orgId = rows[0].org_id
    try {
      const before = await runAutoValidation(orgId)
      assert.equal(before.passed, false)
      assert.deepEqual(before.details.documents.missing, ['DIRECTOR_ID', 'LEGAL_REPRESENTATION'])

      for (const type of ['DIRECTOR_ID', 'LEGAL_REPRESENTATION']) {
        await query(
          `INSERT INTO kyc_documents (org_id, doc_type, original_name, stored_name, size_bytes) VALUES ($1, $2, 'doc.pdf', 'doc.pdf', 10)`,
          [orgId, type],
        )
      }
      const after = await runAutoValidation(orgId)
      assert.equal(after.passed, true)
      assert.equal(after.details.documents.individual_delegate, true)
      // A person has no directors or owners to declare: no such warnings.
      assert.deepEqual(after.details.warnings.filter((w) => /director|beneficial owner/i.test(w)), [])
      const stage = await query('SELECT onboarding_stage FROM organizations WHERE org_id = $1', [orgId])
      assert.equal(stage.rows[0].onboarding_stage, 4, 'moves on to AML/PEP screening, which still applies')
    } finally {
      await query('DELETE FROM organizations WHERE org_id = $1', [orgId])
    }
  })
})
