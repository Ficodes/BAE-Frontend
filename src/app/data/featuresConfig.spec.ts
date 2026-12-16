import { environment } from 'src/environments/environment';
import { applyRuntimeFeaturesConfig, FEATURE_FLAG_DEFINITIONS, readFeaturesConfig } from './featuresConfig';

describe('featuresConfig sovereignty assessment flag', () => {
  const initial = environment.SOVEREIGNTY_ASSESSMENT_ENABLED;
  afterEach(() => environment.SOVEREIGNTY_ASSESSMENT_ENABLED = initial);

  it('is listed in the administration', () => {
    expect(FEATURE_FLAG_DEFINITIONS.some(definition => definition.key === 'sovereigntyAssessmentEnabled')).toBeTrue();
  });

  it('reads the flag from the backend config', () => {
    expect(readFeaturesConfig({ sovereigntyAssessmentEnabled: true }).sovereigntyAssessmentEnabled).toBeTrue();
    expect(readFeaturesConfig({ sovereigntyAssessmentEnabled: 'yes' }).sovereigntyAssessmentEnabled).toBeUndefined();
  });

  it('is off unless the config enables it', () => {
    environment.SOVEREIGNTY_ASSESSMENT_ENABLED = true;
    applyRuntimeFeaturesConfig({});
    expect(environment.SOVEREIGNTY_ASSESSMENT_ENABLED).toBeFalse();

    applyRuntimeFeaturesConfig({ sovereigntyAssessmentEnabled: true });
    expect(environment.SOVEREIGNTY_ASSESSMENT_ENABLED).toBeTrue();
  });
});
