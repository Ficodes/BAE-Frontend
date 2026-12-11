// The product spec editor stores the product details (how it works, key
// features, business benefits, use cases and FAQs) inside the TMF
// `description` field, after the overview text, wrapped in these markers.
export const PRODUCT_DETAILS_START = '<!--dome:details:start-->';
export const PRODUCT_DETAILS_END = '<!--dome:details:end-->';

export interface ProductDetailIconItem { name: string; description: string; icon: string | null; }
export interface ProductDetailItem { name: string; description: string; }
export interface ProductDetailFaq { question: string; answer: string; }

export interface ParsedProductSpecDescription {
  overview: string;
  howItWorks: string;
  keyFeatures: ProductDetailIconItem[];
  businessBenefits: ProductDetailItem[];
  useCases: ProductDetailIconItem[];
  faqs: ProductDetailFaq[];
}

export function parseProductSpecDescription(raw: unknown): ParsedProductSpecDescription {
  const text = (raw ?? '').toString();
  const parsed: ParsedProductSpecDescription = {
    overview: text,
    howItWorks: '',
    keyFeatures: [],
    businessBenefits: [],
    useCases: [],
    faqs: []
  };
  const startIdx = text.indexOf(PRODUCT_DETAILS_START);
  if (startIdx === -1) return parsed;

  parsed.overview = text.slice(0, startIdx).replace(/\n+$/, '');
  const endIdx = text.indexOf(PRODUCT_DETAILS_END);
  const inner = text.slice(startIdx + PRODUCT_DETAILS_START.length, endIdx > -1 ? endIdx : undefined);
  try {
    const doc = new DOMParser().parseFromString(`<div>${inner}</div>`, 'text/html');
    const how = doc.querySelector('[data-dome-section="how-it-works"]');
    if (how) parsed.howItWorks = how.getAttribute('data-text') || how.querySelector('p')?.textContent || '';
    parsed.keyFeatures = parseIconItems(doc, 'key-features');
    parsed.businessBenefits = parseItems(doc, 'business-benefits');
    parsed.useCases = parseIconItems(doc, 'use-cases');
    const faqSection = doc.querySelector('[data-dome-section="faqs"]');
    if (faqSection) {
      parsed.faqs = Array.from(faqSection.querySelectorAll('li')).map(li => ({
        question: li.getAttribute('data-q') || '',
        answer: li.getAttribute('data-a') || ''
      }));
    }
  } catch { }
  return parsed;
}

function sectionItems(doc: Document, key: string): HTMLLIElement[] {
  const section = doc.querySelector(`[data-dome-section="${key}"]`);
  return section ? Array.from(section.querySelectorAll('li')) : [];
}

function parseItems(doc: Document, key: string): ProductDetailItem[] {
  return sectionItems(doc, key).map(li => ({
    name: li.getAttribute('data-name') || li.querySelector('strong')?.textContent || '',
    description: li.getAttribute('data-desc') || ''
  }));
}

function parseIconItems(doc: Document, key: string): ProductDetailIconItem[] {
  return sectionItems(doc, key).map(li => ({
    name: li.getAttribute('data-name') || li.querySelector('strong')?.textContent || '',
    description: li.getAttribute('data-desc') || '',
    icon: li.getAttribute('data-icon') || null
  }));
}
