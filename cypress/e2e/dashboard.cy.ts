import { init_config, init_stat, checkHeaderPreLogin, loginAcc } from "../support/constants"

describe('/dashboard',{
    viewportHeight: 800,
    viewportWidth: 1080,
  },
  () => {

    it('should login successfully and show the required components in pre-login and post-login', () => {
       loginAcc()
    })

    it('should explain an expired login once and allow the user to retry', () => {
        checkHeaderPreLogin()
        cy.visit('/dashboard?loginError=timeout', {
            onBeforeLoad(win) {
                win.localStorage.setItem('current_language', 'en')
            }
        })
        cy.get('app-notification [role="alert"]')
            .should('be.visible')
            .and('contain.text', 'Your login has expired. Please try again.')
            .and(($alert) => {
                const doc = $alert[0].ownerDocument
                const rect = $alert[0].getBoundingClientRect()
                const header = doc.querySelector('bae-header nav')!.getBoundingClientRect()
                expect(rect.top).to.be.greaterThan(header.bottom)
                expect(rect.left + rect.width / 2).to.be.closeTo(doc.documentElement.clientWidth / 2, 1)
            })
        cy.getBySel('notification-countdown').should('be.visible')
        cy.location('search').should('eq', '')
        cy.login().should('be.visible').and('be.enabled')
        cy.get('app-notification [role="alert"]', { timeout: 5000 }).should('not.exist')

        cy.reload()
        cy.get('app-dashboard').should('exist')
        cy.get('app-notification').should('not.contain.text', 'Your login has expired.')
    })

    it('should have all required elements in dashboard', ()=>{
        checkHeaderPreLogin()
        cy.getBySel('browseServicesDashboard').should('not.be.disabled')
        cy.getBySel('mainText').should('exist')
        cy.getBySel('publishOff').should('exist')
        cy.getBySel('publishOff').should('have.attr', 'href', init_config.domeRegister)
        cy.getBySel('vServices').should('exist')
        cy.getBySel('vServices').invoke('text').should((text) => {
            expect(text.trim()).to.eq('1 verified services')
        })
        cy.getBySel('rPublishers').should('exist')
        cy.getBySel('rPublishers').invoke('text').should((text) => {
            expect(text.trim()).to.eq('1 registered providers')
        })
        cy.getBySel('nameServices').should('have.length', init_stat.services.length)
        cy.getBySel('nameOrgs').should('have.length', init_stat.organizations.length)

    })

})
