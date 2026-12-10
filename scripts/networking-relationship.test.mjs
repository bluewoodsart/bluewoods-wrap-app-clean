import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const model = readFileSync(new URL('../src/components/admin/networkingRelationship.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(model, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { networkingRelationship, NETWORK_RELATIONSHIPS } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(js));
const screen = readFileSync(new URL('../src/components/admin/BusinessCardNetworking.tsx', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../supabase/migrations/20261210000054_bwb_networking_relationship.sql', import.meta.url), 'utf8');

test('explicit relationship survives source and verification changes', () => {
  for (const { value } of NETWORK_RELATIONSHIPS) {
    assert.equal(networkingRelationship({ crm_relationship: value, source: 'Inbound voicemail', status: 'discovered' }), value);
  }
});
test('only the exact legacy intake tag becomes inbound', () => {
  assert.equal(networkingRelationship({ source: 'Inbound voicemail' }), 'inbound_lead');
  assert.equal(networkingRelationship({ source: ' INBOUND VOICEMAIL ' }), 'inbound_lead');
  assert.equal(networkingRelationship({ source: 'manual' }), 'unclassified');
  assert.equal(networkingRelationship({ source: 'possible inbound voicemail' }), 'unclassified');
});
test('verification or pipeline status never guesses a client or vendor', () => {
  assert.equal(networkingRelationship({ status: 'selling', verification_status: 'verified', business_category: 'Installer' }), 'unclassified');
});
test('Networking uses the same relationship for filter and editing', () => {
  assert.match(screen, /networkingRelationship\(lead\) !== relationshipFilter/);
  assert.match(screen, /value=\{networkingRelationship\(lead\)\}/);
  assert.match(screen, /updateLead\(id, \{ crm_relationship: relationship \}\)/);
  assert.match(screen, /draft.relationship === 'unclassified' \? \{\} : \{ crm_relationship: draft.relationship \}/);
});
test('database restricts known codes without a backfill or permission change', () => {
  for (const { value } of NETWORK_RELATIONSHIPS) assert.ok(migration.includes("'" + value + "'"));
  assert.doesNotMatch(migration, /\b(?:update|delete|drop|grant|revoke|policy)\b/i);
});
