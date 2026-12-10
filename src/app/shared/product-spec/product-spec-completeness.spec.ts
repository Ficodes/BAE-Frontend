import { isProductSpecValidatable } from './product-spec-completeness';
import { PRODUCT_DETAILS_END, PRODUCT_DETAILS_START, parseProductSpecDescription } from './product-spec-description';

const HOW_IT_WORKS = '<section data-dome-section="how-it-works" data-text="It works"><h3>How</h3><p>It works</p></section>';

function description(overview: string, details = HOW_IT_WORKS): string {
  return `${overview}\n${PRODUCT_DETAILS_START}\n${details}\n${PRODUCT_DETAILS_END}`;
}

function completeSpec(extra: any = {}): any {
  return {
    name: 'Product',
    description: description('Overview'),
    attachment: [{ name: 'Profile Picture', url: 'https://files.test/image.png', attachmentType: 'image/png' }],
    productSpecCharacteristic: [],
    ...extra
  };
}

function dspChars(): any[] {
  const char = (valueType: string, value: any) => ({ id: valueType, valueType, productSpecCharacteristicValue: [{ value, isDefault: true }] });
  return [
    char('endpointUrl', 'https://endpoint.test'),
    char('upstreamAddress', 'https://upstream.test'),
    char('transferType', 'HttpData-PULL'),
    char('targetSpecification', { target: 'x' }),
    char('serviceConfiguration', { service: 'x' }),
    char('credentialsConfig', { credentials: 'x' }),
    char('authorizationPolicy', { policy: 'x' })
  ];
}

describe('isProductSpecValidatable', () => {
  it('accepts a spec with all the mandatory information', () => {
    expect(isProductSpecValidatable(completeSpec(), false)).toBeTrue();
  });

  it('does not depend on having characteristics', () => {
    expect(isProductSpecValidatable(completeSpec({ productSpecCharacteristic: undefined }), false)).toBeTrue();
  });

  it('rejects specs missing a mandatory field', () => {
    expect(isProductSpecValidatable(null, false)).toBeFalse();
    expect(isProductSpecValidatable(completeSpec({ name: '  ' }), false)).toBeFalse();
    expect(isProductSpecValidatable(completeSpec({ attachment: [] }), false)).toBeFalse();
    expect(isProductSpecValidatable(completeSpec({ description: description('') }), false)).toBeFalse();
    expect(isProductSpecValidatable(completeSpec({ description: 'Overview only' }), false)).toBeFalse();
  });

  it('accepts any image attachment as the product image', () => {
    const spec = completeSpec({ attachment: [{ name: 'logo.png', url: 'https://files.test/logo.png', attachmentType: 'image/png' }] });
    expect(isProductSpecValidatable(spec, false)).toBeTrue();
  });

  it('requires the dataspace configuration for DSP compatible specs', () => {
    const dsp = completeSpec({ externalId: 'ext-1' });
    expect(isProductSpecValidatable(dsp, true)).toBeFalse();
    expect(isProductSpecValidatable({ ...dsp, productSpecCharacteristic: dspChars().slice(1) }, true)).toBeFalse();
    expect(isProductSpecValidatable({ ...dsp, productSpecCharacteristic: dspChars() }, true)).toBeTrue();
    expect(isProductSpecValidatable(dsp, false)).toBeTrue();
  });
});

describe('parseProductSpecDescription', () => {
  it('returns the raw text as overview when there are no product details', () => {
    expect(parseProductSpecDescription('Plain text')).toEqual(jasmine.objectContaining({ overview: 'Plain text', howItWorks: '' }));
  });

  it('extracts the overview and the product details', () => {
    const faqs = '<section data-dome-section="faqs"><ul><li data-q="Q" data-a="A"></li></ul></section>';
    const features = '<section data-dome-section="key-features"><ul><li data-name="Fast" data-desc="Very" data-icon="bolt"></li></ul></section>';
    const parsed = parseProductSpecDescription(description('Overview', `${HOW_IT_WORKS}\n${features}\n${faqs}`));

    expect(parsed.overview).toBe('Overview');
    expect(parsed.howItWorks).toBe('It works');
    expect(parsed.keyFeatures).toEqual([{ name: 'Fast', description: 'Very', icon: 'bolt' }]);
    expect(parsed.faqs).toEqual([{ question: 'Q', answer: 'A' }]);
  });
});
