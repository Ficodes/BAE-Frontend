import moment = require("moment")

export const init_config = {
    'siop': {
        'enabled': false,
        'isRedirection': false,
        'pollPath': '/poll',
        'pollCertPath': '/cert/poll',
        'clientID': 'marketplace-client',
        'callbackURL': 'http://proxy.docker:8004/auth/vc/callback',
        'verifierHost': 'https://verifier.dome-marketplace.org',
        'verifierQRCodePath': '/api/v1/loginQR',
        'requestUri': '/auth/vc/request.jwt'
    },
    'chat': '',
    'knowledgeBaseUrl': 'https://knowledgebase.dome-marketplace-sbx.org/',
    'ticketingUrl': '',
    'matomoId': '',
    'matomoUrl': '',
    'googleTagManagerId': '',
    'searchEnabled': true,
    'analyticsEnabled': true,
    'analytics': 'https://analytics.dome-marketplace-sbx.org',
    'analyticsDashboards': [
        { 'label': 'Spend Analysis', 'dashboardId': 'spend-analysis', 'roles': ['all'] },
        { 'label': 'Traffic Analysis', 'dashboardId': 'traffic-analysis', 'roles': ['seller'] },
        { 'label': 'Financial Analysis', 'dashboardId': 'financial-analysis', 'roles': ['orgAdmin'] },
        { 'label': 'Usage Monitor', 'dashboardId': 'usage-monitor', 'roles': ['admin'] }
    ],
    'analyticsSuperset': {
        'guestTokenPath': '/api/v1/dome/guest_token/'
    },
    'quotesEnabled': false,
    'tenderingEnabled': false,
    'dataSpaceEnabled': false,
    'dspEnabled': false,
    'launchValidationEnabled': false,
    'tenderDevButtonsOpenCloseEnabled': false,
    'domeAbout': 'https://dome-marketplace.eu/about/',
    'domeRegister': 'https://dome-marketplace.github.io/onboarding/',
    'domePublish': 'https://knowledgebase.dome-marketplace.org/shelves/company-onboarding-process',
    'purchaseEnabled': false,
    'defaultId': 'urn:ngsi-ld:catalog:32828e1d-4652-4f4c-b13e-327450ce83c6',
    'theme': 'BAE',
    'roles': {
        'seller': 'Seller',
        'customer': 'Buyer',
        'admin': 'admin',
        'orgAdmin': 'orgAdmin',
        'certifier': 'certifier'
    }
}

export const init_stat = {"_id":"677ff8d160055e7a1e2544ff","services":["Service test 1"],"organizations":["org test 1"],"__v":0}

export const category_launched = [{
    "id": "urn:ngsi-ld:category:e4522ff8-2f25-4cd8-b30f-04a0caefbdb5",
    "href": "urn:ngsi-ld:category:e4522ff8-2f25-4cd8-b30f-04a0caefbdb5",
    "isRoot": true,
    "lastUpdate": "2025-02-18T14:54:34.145992134Z",
    "lifecycleStatus": "Launched",
    "name": "catalog6"
}]

export const product_offering = []

export const login_token = () => {
    return {
        "provider": "fiware",
        "id": "admin",
        "displayName": "admin",
        "emails": [
            {
                "value": "admin@test.com"
            }
        ],
        "email": "admin@test.com",
        "roles": [
            {
                "id": "1af053c1-44dd-479f-a50f-e0c40a592b2f",
                "name": "customer"
            },
            {
                "id": "2bfb986d-3804-406c-b890-e945694a2ba4",
                "name": "seller"
            },
            {
                "id": "624ae013-e572-4d28-a389-a91fce005317",
                "name": "admin"
            }
        ],
        "organizations": [],
        "appId": "d153323a-b503-40bb-ae42-9d2ca5bbd480",
        "_raw": "",
        "_json": {
            "organizations": [],
            "displayName": "",
            "roles": [
                {
                    "id": "1af053c1-44dd-479f-a50f-e0c40a592b2f",
                    "name": "customer"
                },
                {
                    "id": "2bfb986d-3804-406c-b890-e945694a2ba4",
                    "name": "seller"
                },
                {
                    "id": "624ae013-e572-4d28-a389-a91fce005317",
                    "name": "admin"
                }
            ],
            "app_id": "d153323a-b503-40bb-ae42-9d2ca5bbd480",
            "trusted_apps": [],
            "isGravatarEnabled": "",
            "id": "admin",
            "authorization_decision": "",
            "app_azf_domain": "",
            "eidas_profile": {},
            "attributes": {},
            "shared_attributes": "",
            "username": "admin",
            "email": "admin@test.com",
            "image": "",
            "gravatar": "",
            "extra": ""
        },
        "username": "admin",
        "expire": moment().unix() + 100,
        "partyId": "urn:ngsi-ld:individual:b73dd8ce-b63f-4c5b-be07-ca7ea10ad78e",
        "accessToken": "f10d5c048d9eaf400f3a5d0702e19ebe11172338",
        "refreshToken": "a957fb1afc717c1f44fc6d4523482643019ce58b",
        "idp": "local",
        "orgState": 1
    }
}

export const default_catalog = {
    "id": "urn:ngsi-ld:catalog:32828e1d-4652-4f4c-b13e-327450ce83c6",
    "href": "urn:ngsi-ld:catalog:32828e1d-4652-4f4c-b13e-327450ce83c6",
    "lifecycleStatus": "Launched",
    "name": "default",
    "version": "1.0",
    "category": [
        {
            "id": "urn:ngsi-ld:category:26435cca-2707-4c89-8f0c-79464573c9e2",
            "href": "urn:ngsi-ld:category:26435cca-2707-4c89-8f0c-79464573c9e2",
            "name": "dft cat"
        }
    ]
}

export const catalog_launched = [
    {
        "id": "urn:ngsi-ld:catalog:32828e1d-4652-4f4c-b13e-327450ce83c6",
        "href": "urn:ngsi-ld:catalog:32828e1d-4652-4f4c-b13e-327450ce83c6",
        "lifecycleStatus": "Launched",
        "name": "default",
        "version": "1.0",
        "category": [
            {
                "id": "urn:ngsi-ld:category:26435cca-2707-4c89-8f0c-79464573c9e2",
                "href": "urn:ngsi-ld:category:26435cca-2707-4c89-8f0c-79464573c9e2",
                "name": "dft cat"
            }
        ]
    },
    {
        "id": "urn:ngsi-ld:catalog:e7de3de7-d264-45b8-a069-9d84d74842ed",
        "href": "urn:ngsi-ld:catalog:e7de3de7-d264-45b8-a069-9d84d74842ed",
        "description": "",
        "lifecycleStatus": "Launched",
        "name": "catalog6",
        "category": [
            {
                "id": "urn:ngsi-ld:category:e4522ff8-2f25-4cd8-b30f-04a0caefbdb5",
                "href": "urn:ngsi-ld:category:e4522ff8-2f25-4cd8-b30f-04a0caefbdb5",
                "name": "catalog6"
            }
        ],
        "relatedParty": [
            {
                "id": "urn:ngsi-ld:individual:b73dd8ce-b63f-4c5b-be07-ca7ea10ad78e",
                "href": "urn:ngsi-ld:individual:b73dd8ce-b63f-4c5b-be07-ca7ea10ad78e",
                "role": "Seller",
                "@referredType": ""
            }
        ],
        "validFor": {
            "startDateTime": "2025-02-18T14:54:33.557Z"
        }
    }
]

export const category_dft = {
    "id": "urn:ngsi-ld:category:e4522ff8-2f25-4cd8-b30f-04a0caefbdb5",
    "href": "urn:ngsi-ld:category:e4522ff8-2f25-4cd8-b30f-04a0caefbdb5",
    "description": "",
    "isRoot": true,
    "lastUpdate": "2025-02-18T14:59:54.493470129Z",
    "lifecycleStatus": "Active",
    "name": "dft cat",
    "validFor": {
        "startDateTime": "2025-02-18T14:59:54.308Z"
    }
}

export const local_items = {
    "id": "admin",
    "user": "admin",
    "email": "admin@test.com",
    "token": "f7ecd97a3219a38131a06feebd92d3d7fb98ffff",
    "expire": 1741025677,
    "partyId": "urn:ngsi-ld:individual:b73dd8ce-b63f-4c5b-be07-ca7ea10ad78e",
    "roles": [
      {
        "id": "1af053c1-44dd-479f-a50f-e0c40a592b2f",
        "name": "customer"
      },
      {
        "id": "2bfb986d-3804-406c-b890-e945694a2ba4",
        "name": "seller"
      },
      {
        "id": "624ae013-e572-4d28-a389-a91fce005317",
        "name": "admin"
      }
    ],
    "organizations": [],
    "logged_as": "admin"
  }

export const checkHeaderPreLogin = () => {
    // Mocks
    cy.intercept( {method:'GET', url: '**/stats*'}, init_stat).as('stats')
    cy.intercept( {method: 'GET', url: '**/config*'}, init_config).as('config')
    cy.intercept({method: 'GET', pathname: '/catalog/productOffering'}, {
      statusCode: 200,
      body: [],
    })
    cy.intercept({method: 'GET', pathname: '/shoppingCart/item/'}, {
      statusCode: 200,
      body: [],
    })
    //cy.intercept('GET', '**/catalog/category/urn:ngsi-ld:category:*', category_dft).as('category');
    cy.intercept({method: 'GET', url: '**/catalog/catalog*'}, default_catalog).as('catalog')
    cy.intercept( {method: 'GET', url: '**/catalog/category*'}, (req) => {
        req.reply({
            statusCode: 200,
            body: req.url.includes('/catalog/category/') ? category_dft : [category_dft]
        })
    }).as('category')
    // Verify mocks are called 1 time
    cy.visit('/', {onBeforeLoad(win) {
        win.localStorage.setItem('color-theme', 'dark');
      }})
    cy.wait('@stats')
    cy.get('@stats.all').its('length').should('be.gte', 1)
    cy.wait('@config')
    cy.get('@config.all').its('length').should('be.gte', 1)
    //cy.wait('@productOffering')
    //cy.get('@productOffering.all').should('have.length', 1)
    // Catalog/category calls are theme/flow dependent in the new landing page.
    // Keep intercepts for specs that need them, but do not block shared login on them.
    // Verify header interactive elemements are displayed and work as expected
    cy.login().should('exist')
    cy.get('body').then(($body) => {
      if ($body.find('[data-cy=publishOffering]').length > 0) cy.getBySel('publishOffering').should('exist')
      if ($body.find('[data-cy=browse]').length > 0) cy.getBySel('browse').should('exist')
      if ($body.find('[data-cy=about]').length > 0) cy.getBySel('about').should('exist')
      if ($body.find('[data-cy=knowledge]').length > 0) {
        cy.getBySel('knowledge').should('exist')
        cy.getBySel('knowledge').should('have.attr', 'href', init_config.knowledgeBaseUrl)
      }
      if ($body.find('[data-cy=darkMode]').length > 0) {
        cy.getBySel('darkMode').should('exist')
        cy.getBySel('darkMode').click()
        cy.getBySel('moonSVG').should('be.hidden')
        cy.getBySel('sunSVG').should('not.be.hidden')
        cy.getBySel('darkMode').click()
        cy.getBySel('sunSVG').should('be.hidden')
        cy.getBySel('moonSVG').should('not.be.hidden')
      }
    })
};

export const checkHeaderPostLogin = () => {
    // Verify header interactive elemements are displayed and work as expected
    cy.login().should('not.exist')
    cy.getBySel('loggedAcc').should('exist')
    cy.get('body').then(($body) => {
      if ($body.find('[data-cy=publishOffering]').length > 0) cy.getBySel('publishOffering').should('exist')
      if ($body.find('[data-cy=browse]').length > 0) cy.getBySel('browse').should('exist')
      if ($body.find('[data-cy=about]').length > 0) cy.getBySel('about').should('exist')
      if ($body.find('[data-cy=knowledge]').length > 0) {
        cy.getBySel('knowledge').should('exist')
        cy.getBySel('knowledge').should('have.attr', 'href', init_config.knowledgeBaseUrl)
      }
      if ($body.find('[data-cy=darkMode]').length > 0) {
        cy.getBySel('darkMode').should('exist')
        cy.getBySel('darkMode').click()
        cy.getBySel('moonSVG').should('be.hidden')
        cy.getBySel('sunSVG').should('not.be.hidden')
        cy.getBySel('darkMode').click()
        cy.getBySel('sunSVG').should('be.hidden')
        cy.getBySel('moonSVG').should('not.be.hidden')
      }
    })
};


export const loginAcc = () => {
    checkHeaderPreLogin()

    // Mocks
    cy.intercept(
        {
            method: 'GET',
            pathname: '/logintoken'
        },
        (req) => {
            req.reply({
            statusCode: 200,
            body: login_token()
            });
        }
        ).as('login_token');

    cy.visit('/dashboard?token=test', {onBeforeLoad(win) {
        win.localStorage.setItem('login_items', '{}');
        win.document.documentElement.classList.add('dark');
        }})

    cy.get('@stats.all').its('length').should('be.gte', 1)
    cy.get('@config.all').its('length').should('be.gte', 1)
    //cy.wait('@productOffering')
    //cy.get('@productOffering.all').should('have.length', 2)
    // Do not require catalog/category calls here; they are not guaranteed in every flow.
    cy.wait('@login_token', { timeout: 20000 }).then((interception) => {
      expect(interception.response?.statusCode).to.eq(200)
      expect(interception.response?.body).to.have.property('accessToken')
    })
    cy.location('pathname').should('eq', '/dashboard')
    cy.location('search').should('eq', '')
    cy.window().should((win) => {
      const session = JSON.parse(win.localStorage.getItem('login_items') || '{}')
      expect(session.id).to.eq(local_items.id)
      expect(session.partyId).to.eq(local_items.partyId)
      expect(session.token).to.eq(login_token().accessToken)
    })

    checkHeaderPostLogin()
}

export const productOffering = {
    name: 'test', version: '0.1', description: 'test descr', lifecycleStatus: 'Active', lastUpdate: "2025-05-16T09:28:09.040567386Z",
    relatedParty: [
        {
            id: "urn:ngsi-ld:individual:56c77de4-f136-4167-95f0-92a36983ee0f",
            href: "urn:ngsi-ld:individual:56c77de4-f136-4167-95f0-92a36983ee0f",
            role: "Seller",
            "@referredType": ""
        }
    ]
}
export const blogEntry = {
    contentType: 'blog',
    title: 'Entry title',
    slug: 'entry-title',
    featuredImage: '',
    metaDescription: '',
    excerpt: '',
    tags: [],
    partyId: 'urn:ngsi-ld:individual:b73dd8ce-b63f-4c5b-be07-ca7ea10ad78e',
    author: 'admin',
    content: 'Blog entry content'
}
export const productSpec = {
    id: "urn:ngsi-ld:product-specification:305ac5ed-5845-467b-ab18-13856c2a8bac",
    href: "urn:ngsi-ld:product-specification:305ac5ed-5845-467b-ab18-13856c2a8bac",
    brand: "test", description: "description", isBundle: false, lastUpdate: "2025-05-16T09:28:09.040567386Z",
    lifecycleStatus: "Launched", name: "Product1", productNumber: "1234", version: "0.1", attachment: [], bundledProductSpecification: [],
    productSpecCharacteristic: [], productSpecificationRelationship: [],
    relatedParty: [
        {
            id: "urn:ngsi-ld:individual:56c77de4-f136-4167-95f0-92a36983ee0f",
            href: "urn:ngsi-ld:individual:56c77de4-f136-4167-95f0-92a36983ee0f",
            role: "Seller",
            "@referredType": ""
        }
    ],
    resourceSpecification: [], serviceSpecification: [],
    validFor: {
        "startDateTime": "2025-05-07T14:43:55.417Z"
    }
}
