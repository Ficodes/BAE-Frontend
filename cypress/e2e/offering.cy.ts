import { catalog_launched, category_dft, local_items, loginAcc, productOffering, productSpec } from "../support/constants"

class PriceComponent {
    public name: string;
    public description: string;
    public price: number;
    public type: 'one time' | 'recurring' | 'recurring-prepaid' | 'usage';
    public recurringType?: 'day' | 'week' | 'month' | 'year';
    public usageInput?: [string, string];

}

const OFFER_ID = 'urn:ngsi-ld:product-offering:e2e'
const priceId = (index: number) => `urn:ngsi-ld:product-offering-price:${index}`

const newCatalog = { id: 'catalogId', href: 'catalogId', name: 'catalogTest', description: '', lifecycleStatus: 'Launched', relatedParty: [{
    id: local_items.partyId,
    role: 'Seller',
    '@referredType': ''
}]}

const pricePlan = {
    name: 'test price plan',
    description: 'description price plan test'
}

describe('/my-offerings',{
    viewportHeight: 1080,
    viewportWidth: 1920,
  },
  () => {

    beforeEach(()=>{
        loginAcc()
    })

    it('should create the offer with general info, save each step and publish it from the preview', () => {
        interceptors(undefined)
        openNewOfferForm()

        cy.getBySel('productSpecLockNote').should('be.visible')
        cy.getBySel('catalogLockNote').should('be.visible')
        fillGeneralInfo(productOffering, productSpec, newCatalog)

        // The offer is created once the general info is saved
        cy.wait('@offPOST').then((interception) => {
            const payload = interception.request.body
            expect(interception.request.url).to.contain(`/catalog/${newCatalog.id}/productOffering`)
            expect(payload).to.have.property('name', productOffering.name)
            expect(payload).to.have.property('description', productOffering.description)
            expect(payload).to.have.property('lifecycleStatus', 'Active')
            expect(payload.productSpecification).to.have.property('id', productSpec.id)
            expect(payload.category).to.deep.equal([])
        })

        fillCategory(category_dft)
        cy.wait('@offPATCH').then((interception) => {
            const payload = interception.request.body
            expect(interception.request.url).to.contain(OFFER_ID)
            expect(payload.category).to.deep.equal([{ id: category_dft.id, href: category_dft.id }])
            for (const field of ['id', 'href', 'lifecycleStatus', 'productSpecification', 'relatedParty', 'lastUpdate']) {
                expect(payload, field).not.to.have.property(field)
            }
        })

        fillTermsAndConditions('description test')
        cy.wait('@offPATCH').then((interception) => {
            expect(interception.request.body.productOfferingTerm).to.deep.include({ name: 'License', description: 'description test' })
        })

        // Only quoted and online offers can be created: add a quoted plan
        addQuotedPricePlan('Custom quote')
        cy.wait('@offPricePOST').its('request.body.priceType').should('eq', 'custom')
        cy.wait('@offPATCH').then((interception) => {
            expect(interception.request.body.productOfferingPrice).to.deep.equal([{ id: priceId(0), href: priceId(0) }])
        })

        // Nothing changes in the procurement step: no further requests
        openFinalPreview()
        cy.get('@offPATCH.all').should('have.length', 3)

        cy.getBySel('previewSaveDraft').should('be.visible')
        cy.getBySel('confirmPublish').should('be.enabled').click()
        cy.wait('@offPATCH').then((interception) => {
            expect(interception.request.body).to.deep.equal({ lifecycleStatus: 'Launched' })
        })
        assertCreatedOfferRow(productOffering.name, 'Published')
    })

    it('should create a offering with recurring price plan correctly', () => {
        const priceComponent  : PriceComponent = {
            name: 'test price component',
            description: 'description price component',
            type: 'recurring',
            price: 5.12,
            recurringType: 'week'
        }
        createOfferWithPaidPlan(priceComponent, { usage: [] })
    })

    it('should create a offering with per usage price plan correctly', () => {
        const usageSpecs = [
            {
                "id": "urn:ngsi-ld:usageSpecification:mock",
                "href": "urn:ngsi-ld:usageSpecification:mock",
                "description": "u1",
                "name": "u1",
                "relatedParty": [
                    {
                        "id": "mock:organization",
                        "href": "mock:organization",
                        "role": "Seller",
                        "@referredType": null
                    }
                ],
                "specCharacteristic": [
                    {
                        "description": "m1",
                        "name": "m1",
                        "valueType": "number"
                    },
                    {
                        "description": "m2",
                        "name": "m2",
                        "valueType": "number"
                    }
                ]
            }
        ]
        const priceComponent  : PriceComponent = {
            name: 'test price component',
            description: 'description price component',
            type: 'usage',
            price: 5.12,
            usageInput: ['u1', 'm1']
        }
        createOfferWithPaidPlan(priceComponent, { usage: usageSpecs })
    })

    it('should create a offering with recurring-prepaid price plan correctly', () => {
        const priceComponent  : PriceComponent = {
            name: 'test price component',
            description: 'description price component',
            type: 'recurring-prepaid',
            price: 5.12,
            recurringType: 'week'
        }
        createOfferWithPaidPlan(priceComponent, { usage: [] })
    })

    it('should update the stored price plan when a component is added after saving it', () => {
        const first: PriceComponent = { name: 'setup fee', description: 'first component', type: 'one time', price: 10 }
        const second: PriceComponent = { name: 'weekly fee', description: 'second component', type: 'recurring', price: 2, recurringType: 'week' }
        interceptors({ usage: [] })
        openNewOfferForm()
        fillGeneralInfo(productOffering, productSpec, newCatalog)
        fillCategory(category_dft)
        fillTermsAndConditions('description test')
        addOnlinePaidPricePlan(pricePlan, first)
        cy.wait(['@offPricePOST', '@offPricePOST'])
        // Category, terms, then the price plans step that links the stored plan
        cy.wait(['@offPATCH', '@offPATCH'])
        cy.wait('@offPATCH').then((interception) => {
            expect(interception.request.body.productOfferingPrice).to.deep.equal([{ id: priceId(1), href: priceId(1) }])
        })

        // Back to the price plans step: edit the stored plan and add a component
        cy.getBySel('offerPrevious').click()
        cy.getBySel('pricePlanActions').first().click()
        cy.getBySel('editPricePlan').click()
        addPriceComponent(second)
        cy.getBySel('ppSave').should('not.be.disabled').click()
        cy.getBySel('offerNext').click()

        cy.wait('@offPricePOST').then((interception) => {
            expect(interception.request.body).to.have.property('name', second.name)
        })
        cy.wait('@offPricePATCH').then((interception) => {
            expect(interception.request.url).to.contain(priceId(1))
            expect(interception.request.body).to.have.property('isBundle', true)
            expect(interception.request.body.bundledPopRelationship.map((rel: any) => rel.id)).to.deep.equal([priceId(0), priceId(2)])
        })
        // Only the new component is created: the plan and the first component are not created again
        cy.get('@offPricePOST.all').should('have.length', 3)
    })

    it('should lock the product specification and catalog once the offer is saved', () => {
        interceptors(undefined)
        openNewOfferForm()
        fillGeneralInfo(productOffering, productSpec, newCatalog)
        cy.wait('@offPOST')

        cy.getBySel('offerPrevious').click()
        cy.get('#prodSpecSelect').should('be.disabled')
        cy.getBySel('productSpecUpdateLocked').should('be.visible')
        cy.getBySel('productSpecLockNote').should('not.exist')
        cy.getBySel('offerCatalogSelect').should('be.disabled')
        cy.getBySel('catalogUpdateLocked').should('be.visible')
    })

    it('should ask before leaving with unsaved changes and save them as a draft', () => {
        interceptors(undefined)
        openNewOfferForm()
        fillGeneralInfo(productOffering, productSpec, newCatalog)
        cy.wait('@offPOST')

        cy.getBySel('offerPrevious').click()
        cy.getBySel('offerName').type(' renamed')
        cy.getBySel('offerCancel').click()
        cy.getBySel('offerLeaveSave').should('be.enabled').click()

        cy.wait('@offPATCH').then((interception) => {
            expect(interception.request.body).to.have.property('name', `${productOffering.name} renamed`)
        })
        cy.getBySel('offerRow').should('have.length', 1)
    })
  })


const openNewOfferForm = () => {
    cy.visit('/my-offerings')
    cy.wait('@catalogs')
    cy.get('@catalogs.all').its('length').should('be.gte', 1)

    cy.getBySel('offerSection').click()
    cy.wait('@productOff')
    cy.get('@productOff.all').its('length').should('be.gte', 1)

    cy.getBySel('newOffering').click()
}

const createOfferWithPaidPlan = (priceComponent: PriceComponent, prices: { usage: any[] }) => {
    interceptors(prices)
    openNewOfferForm()

    fillGeneralInfo(productOffering, productSpec, newCatalog)
    cy.wait('@offPOST')
    fillCategory(category_dft)
    fillTermsAndConditions('description test')
    addOnlinePaidPricePlan(pricePlan, priceComponent)

    cy.wait('@offPricePOST').then((interception) => {
        const payload = interception.request.body
        expect(payload).to.have.property('name', priceComponent.name).and.be.a('string')
        expect(payload).to.have.property('description', priceComponent.description).and.be.a('string')
        expect(payload.price).to.have.property('value', priceComponent.price)
        if(priceComponent.recurringType){
            expect(payload).to.have.property('recurringChargePeriodType', priceComponent.recurringType)
        }
    });
    cy.wait('@offPricePOST').then((interception) => {
        const payload = interception.request.body
        expect(payload).to.have.property('name', pricePlan.name).and.be.a('string')
        expect(payload).to.have.property('description', pricePlan.description).and.be.a('string')
        expect(payload).to.have.property('isBundle', true)
        expect(payload.bundledPopRelationship.map((rel: any) => rel.id)).to.deep.equal([priceId(0)])
    });
    // The price plan step links the stored plan to the offer
    cy.wait(['@offPATCH', '@offPATCH'])
    cy.wait('@offPATCH').then((interception) => {
        expect(interception.request.body.productOfferingPrice).to.deep.equal([{ id: priceId(1), href: priceId(1) }])
    })

    openFinalPreview()
    cy.getBySel('previewSaveDraft').click()
    assertCreatedOfferRow(productOffering.name, 'Ready to be published')
    // Saving as a draft without changes sends nothing else
    cy.get('@offPATCH.all').should('have.length', 3)
    cy.get('@offPricePOST.all').should('have.length', 2)
}

const interceptors = (offPricePOST:any) => {
    const defaultCatalog = catalog_launched[0]
    const defaultCategory = category_dft
    let storedOffer: any = null
    let priceCreateCalls = 0
    const catalogFixture = {
        ...defaultCatalog,
        category: [{ id: defaultCategory.id, href: defaultCategory.href, name: defaultCategory.name }]
    }

    cy.intercept({method: 'GET', url: '**/catalog/catalog?*'}, (res)=>{
        res.reply({
            statusCode: 200,
            body: [newCatalog]
        })
    }).as('catalogs')
    cy.intercept({method: 'GET', url: '**/catalog/productOffering?*'}, (res)=>{
        res.reply({
            statusCode: 200,
            body: storedOffer ? [storedOffer] : []
        })
    }).as('productOff')
    cy.intercept({method: 'GET', url: '**/catalog/productSpecification?*'}, (res)=>{
        res.reply({
            statusCode: 200,
            body: [productSpec]
        })
    }).as('productSpec')
    cy.intercept({method: 'GET', pathname: '/catalog/productSpecification/*'}, (req) => {
        expect(decodeURIComponent(new URL(req.url).pathname)).to.eq(`/catalog/productSpecification/${productSpec.id}`)
        req.reply({statusCode: 200, body: productSpec})
    }).as('productSpecDetail')


    cy.intercept({method: 'GET', pathname: `/catalog/catalog/${defaultCatalog.id}`}, {
        statusCode: 200,
        body: catalogFixture
    }).as('defaultCatalog')

    cy.intercept({method: 'GET', pathname: '/catalog/category/*'}, (req) => {
        expect(decodeURIComponent(new URL(req.url).pathname)).to.eq(`/catalog/category/${defaultCategory.id}`)
        req.reply({statusCode: 200, body: defaultCategory})
    }).as('defaultCategory')
    cy.intercept({method: 'GET', url: '**/catalog/category?*'}, (res)=>{
        res.reply({
            statusCode: 200,
            body: res.url.includes('parentId=') ? [] : [defaultCategory]
        })
    }).as('categories')

    // The offer is created once, then every later save PATCHes it
    cy.intercept({method: 'POST', url: `**/catalog/catalog/${newCatalog.id}/productOffering`}, (req)=>{
        storedOffer = { ...productOffering, ...req.body, id: OFFER_ID, href: OFFER_ID }
        req.reply({statusCode: 201, body: storedOffer})
    }).as('offPOST')
    cy.intercept({method: 'PATCH', url: '**/catalog/productOffering/*'}, (req)=>{
        storedOffer = { ...storedOffer, ...req.body }
        req.reply({statusCode: 200, body: storedOffer})
    }).as('offPATCH')
    cy.intercept({method: 'GET', url: '**/offering/*/launch'}, {
        statusCode: 200,
        body: { canBeLaunched: true, errors: [] }
    }).as('launchCheck')

    cy.intercept({method: 'POST', url: '**/catalog/productOfferingPrice'}, (req) => {
        const id = priceId(priceCreateCalls++)
        req.reply({
            statusCode: 201,
            body: {
                ...req.body,
                id,
                href: id
            }
        })
    }).as('offPricePOST')
    cy.intercept({method: 'PATCH', url: '**/catalog/productOfferingPrice/*'}, (req) => {
        const id = decodeURIComponent(new URL(req.url).pathname.split('/').pop() || '')
        req.reply({ statusCode: 200, body: { ...req.body, id, href: id } })
    }).as('offPricePATCH')

    if (offPricePOST){
        cy.intercept({method: 'GET', url: '**/usage/usageSpecification?*'}, (res)=>{
            res.reply({
                statusCode: 200,
                body: offPricePOST.usage
            })
        }).as('usageGET')
    }
}

const fillGeneralInfo = (productOffering: any, productSpec: any, catalog: any) => {
    cy.wait('@productSpec').its('response.statusCode').should('eq', 200)
    cy.wait('@catalogs').its('response.statusCode').should('eq', 200)
    cy.wait('@defaultCatalog').its('response.statusCode').should('eq', 200)
    cy.wait('@defaultCategory').its('response.statusCode').should('eq', 200)
    cy.getBySel('offerName').type(productOffering.name)
    cy.getBySel('prodSpecTrigger').click()
    cy.get('#prodSpecSelect').should('be.enabled').select(productSpec.id)
    cy.getBySel('prodSpecTrigger').trigger('keydown', { key: 'Escape' })
    cy.wait('@productSpecDetail').its('response.statusCode').should('eq', 200)
    cy.get('#prodSpecSelect').should('have.value', productSpec.id)
    cy.getBySel('offerCatalogSelect').select(catalog.id)
    cy.getBySel('offerOverview').type(productOffering.description)
    cy.getBySel('offerNext').should('contain.text', 'Save and continue').click()
}

const assertCreatedOfferRow = (name: string, status: string) => {
    cy.getBySel('offerRow').should('have.length', 1)
    cy.getBySel('offerTitle').should('contain.text', name)
    cy.getBySel('offerStatus').should('contain.text', status)
    cy.getBySel('offerActions').find('button').should('have.length.at.least', 1)
}

const fillCategory = (category: any) => {
    cy.get('#rootCategorySelect').find(`option[value="${category.id}"]`).should('have.text', category.name)
    cy.get('#rootCategorySelect').select(category.id)
    cy.getBySel('offerNext').click()
}

const fillTermsAndConditions = (description: string) => {
    cy.getBySel('tcText').find('[data-cy="textArea"]').type(description)
    cy.getBySel('offerNext').click()
}

const addPriceComponent = (priceComponent: PriceComponent) => {
    cy.getBySel('addPriceComponent').click()
    cy.getBySel('pcName').type(priceComponent.name)
    cy.getBySel('pcDescription').type(priceComponent.description)
    cy.getBySel('pcBasePrice').type(String(priceComponent.price))
    cy.getBySel('pcPriceType').click()
    cy.get(`[data-cy="pcPriceType-${priceComponent.type}"]`).click()
    if (priceComponent.recurringType){
        cy.get(`[data-cy="pcRecurringPeriod-${priceComponent.recurringType}"]`).check()
    }
    else if (priceComponent.usageInput){
        cy.wait('@usageGET')
        cy.getBySel('pcUsageSpec').select(priceComponent.usageInput[0])
        const metric = priceComponent.usageInput[1]
        cy.getBySel('pcMetric').click()
        cy.getBySel('pcMetricOption').filter((_, option) => (option as HTMLInputElement).value === metric).click()
    }
    cy.getBySel('pcSave').click()
}

const addQuotedPricePlan = (name: string) => {
    cy.getBySel('offerKinds').children('button').should('have.length', 2)
    cy.getBySel('offerKind-online').should('be.visible')
    cy.getBySel('offerKind-tailored').click()
    cy.getBySel('addPricePlan').click()
    cy.getBySel('ppName').type(name)
    cy.getBySel('ppSave').click()
    cy.getBySel('offerNext').click()
}

const addOnlinePaidPricePlan = (pricePlan:any, priceComponent:PriceComponent) => {
    cy.getBySel('offerKind-online').click()
    cy.getBySel('addPricePlan').click()
    cy.getBySel('flexPlanType').click()
    cy.getBySel('selectPlanTypeContinue').click()

    cy.getBySel('paidName').type(pricePlan.name)
    cy.getBySel('paidDescription').find('[data-cy="textArea"]').type(pricePlan.description)
    addPriceComponent(priceComponent)
    cy.getBySel('ppSave').should('not.be.disabled').click()
    cy.getBySel('offerNext').click()
}

/** Last step: "Preview and finish" opens the mandatory preview with the save and publish actions. */
const openFinalPreview = () => {
    cy.getBySel('offerFinish').click()
    cy.get('app-product-details').should('be.visible')
    cy.getBySel('confirmPublish').should('be.visible')
}
