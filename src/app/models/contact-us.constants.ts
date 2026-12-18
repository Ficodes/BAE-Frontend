export const CONTACT_US_SUPPORT_TYPES = ['general', 'technical', 'onboarding', 'legal'] as const;

export type ContactUsSupportType = typeof CONTACT_US_SUPPORT_TYPES[number];

// Destinations configured by admins. Compliance receives compliance notifications
// and is not offered as a public Contact Us option.
export const CONTACT_US_DESTINATION_TYPES = [...CONTACT_US_SUPPORT_TYPES, 'compliance'] as const;

export type ContactUsDestinationType = typeof CONTACT_US_DESTINATION_TYPES[number];

export type ContactUsDestinations = Record<ContactUsDestinationType, string>;
