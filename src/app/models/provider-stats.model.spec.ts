import { applyProviderStatsTransition, ProviderStats } from './provider-stats.model';

describe('applyProviderStatsTransition', () => {
  const counts = (Active: number, Launched = 0, Retired = 0, Obsolete = 0) => ({ Active, Launched, Retired, Obsolete });
  const stats = (): ProviderStats => ({
    productOffering: counts(2, 1),
    catalog: counts(0),
    productSpecification: counts(3),
    serviceSpecification: counts(0),
    resourceSpecification: counts(0),
    usageSpecification: counts(0)
  });

  it('should move an item from its previous to its next status', () => {
    const next = applyProviderStatsTransition(stats(), {
      entity: 'productOffering', previousLifecycleStatus: 'Active', nextLifecycleStatus: 'Launched'
    });
    expect(next?.productOffering).toEqual(counts(1, 2));
  });

  it('should only remove a permanently deleted item from its previous status', () => {
    const next = applyProviderStatsTransition(stats(), {
      entity: 'productSpecification', previousLifecycleStatus: 'Active', nextLifecycleStatus: null
    });
    expect(next?.productSpecification).toEqual(counts(2));
  });
});
