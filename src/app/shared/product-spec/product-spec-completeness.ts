import { environment } from 'src/environments/environment';
import { parseProductSpecDescription } from './product-spec-description';

// Characteristic value types that a DSP compatible product spec must define
// (the dataspace configuration step of the product spec editor).
const REQUIRED_DSP_VALUE_TYPES = [
  'upstreamAddress',
  'transferType',
  'targetSpecification',
  'serviceConfiguration',
  'credentialsConfig',
  'authorizationPolicy'
];

export function isDspProductSpecEnabled(): boolean {
  return !!environment.DSP_ENABLED && !!environment.DATA_SPACE_ENABLED;
}

export function productSpecImageAttachment(spec: any): any | null {
  const list: any[] = Array.isArray(spec?.attachment) ? spec.attachment : [];
  return list.find(a => a?.name === 'Profile Picture' && !!a?.url)
    || list.find(a => (a?.attachmentType || '').startsWith('image') && !!a?.url)
    || null;
}

function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  return typeof value === 'string' ? value.trim().length > 0 : true;
}

function characteristicHasValue(char: any): boolean {
  return hasValue(char?.productSpecCharacteristicValue?.[0]?.value);
}

function hasDspConfiguration(spec: any): boolean {
  const chars: any[] = Array.isArray(spec?.productSpecCharacteristic) ? spec.productSpecCharacteristic : [];
  const withValue = chars.filter(characteristicHasValue);
  return withValue.some(char => char.valueType === 'endpointUrl')
    && REQUIRED_DSP_VALUE_TYPES.every(type => withValue.some(char => char.valueType === type));
}

/**
 * Whether a saved product specification has all the mandatory information
 * required to be validated (launched). This is the single source of truth
 * used by the product spec editor and the product spec list.
 */
export function isProductSpecValidatable(spec: any, dspEnabled: boolean = isDspProductSpecEnabled()): boolean {
  if (!spec) return false;
  if (!hasValue(spec.name)) return false;
  if (!productSpecImageAttachment(spec)) return false;

  const description = parseProductSpecDescription(spec.description);
  if (!hasValue(description.overview) || !hasValue(description.howItWorks)) return false;

  if (dspEnabled && spec.externalId && !hasDspConfiguration(spec)) return false;
  return true;
}
