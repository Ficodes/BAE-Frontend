import { jwtDecode } from 'jwt-decode';

const ALLOWED_COMPLIANCE_LEVELS = ['NL', 'BL', 'P', 'PP'];

function extractCredential(decoded: any): any {
  if (!decoded) return null;

  if (decoded.verifiableCredential) return decoded.verifiableCredential;
  if (decoded.vc) return decoded.vc;
  if (decoded.credentialSubject) return decoded;

  return null;
}

export function extractComplianceLevelFromVcToken(vcToken: any): string {
  if (!vcToken || typeof vcToken !== 'string') return 'NL';

  try {
    const credential = extractCredential(jwtDecode(vcToken));
    const level = credential?.credentialSubject?.['gx:labelLevel'];

    return typeof level === 'string' && ALLOWED_COMPLIANCE_LEVELS.includes(level) ? level : 'NL';
  } catch {
    return 'NL';
  }
}

export interface ComplianceLevelInfo {
  level: 'BL' | 'P' | 'PP';
  nameKey: string;
  descriptionKey: string;
}

const COMPLIANCE_LEVEL_INFO: Record<ComplianceLevelInfo['level'], ComplianceLevelInfo> = {
  BL: { level: 'BL', nameKey: 'PRODUCT_DETAILS._compliance_baseline', descriptionKey: 'PRODUCT_DETAILS._compliance_baseline_desc' },
  P: { level: 'P', nameKey: 'PRODUCT_DETAILS._compliance_professional', descriptionKey: 'PRODUCT_DETAILS._compliance_professional_desc' },
  PP: { level: 'PP', nameKey: 'PRODUCT_DETAILS._compliance_professional_plus', descriptionKey: 'PRODUCT_DETAILS._compliance_professional_plus_desc' }
};

/**
 * Name and description of a reached compliance level. A compliance credential
 * always holds at least Baseline, so 'NL' (no credential, or one that cannot
 * be read) has no info.
 */
export function complianceLevelInfo(level: string | null | undefined): ComplianceLevelInfo | null {
  return level && Object.prototype.hasOwnProperty.call(COMPLIANCE_LEVEL_INFO, level)
    ? COMPLIANCE_LEVEL_INFO[level as ComplianceLevelInfo['level']]
    : null;
}
