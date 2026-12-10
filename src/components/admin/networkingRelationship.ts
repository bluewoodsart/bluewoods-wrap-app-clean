export const NETWORK_RELATIONSHIPS = [
  { value: 'unclassified', label: 'Unclassified' },
  { value: 'inbound_lead', label: 'Inbound lead' },
  { value: 'outbound_prospect', label: 'Outbound prospect' },
  { value: 'client', label: 'Confirmed client' },
  { value: 'installer', label: 'Installer' },
  { value: 'partner', label: 'Partner / vendor' },
] as const;

export type NetworkingRelationship = typeof NETWORK_RELATIONSHIPS[number]['value'];

export function networkingRelationship(contact: {
  crm_relationship?: NetworkingRelationship | null;
  source?: string | null;
}): NetworkingRelationship {
  // CRM status and contact verification do not establish a client relationship.
  // Only the deliberately applied intake marker has a legacy interpretation.
  return contact.crm_relationship ??
    (contact.source?.trim().toLowerCase() === 'inbound voicemail' ? 'inbound_lead' : 'unclassified');
}
