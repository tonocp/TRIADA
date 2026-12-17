/// <reference types="cypress" />

describe('PWA installation', () => {
  it('only opens the native install dialog from the install button', () => {
    cy.visit('/');
    cy.get('.app-shell').should('be.visible');
    cy.get('.app-install').should('not.exist');
    const prompt = cy.stub().resolves({ outcome: 'dismissed' });
    cy.window().then((win) => {
      const event = Object.assign(new win.Event('beforeinstallprompt', { cancelable: true }), {
        prompt,
      });
      win.dispatchEvent(event);
      expect(event.defaultPrevented).to.be.true;
      expect(prompt).not.to.have.been.called;
    });
    cy.contains('.app-install button', 'Instalar').click();
    cy.get('.app-install').should('not.exist');
    cy.wrap(prompt).should('have.been.calledOnce');
  });

  it('explains how to install in iOS Safari and remembers closing the offer', () => {
    function visitAsSafari(path: string) {
      cy.visit(path, {
        onBeforeLoad(win) {
          Object.defineProperties(win.navigator, {
            userAgent: { configurable: true, value: 'Version/26.1 Mobile/15E148 Safari/604.1' },
            standalone: { configurable: true, value: false },
            maxTouchPoints: { configurable: true, value: 5 },
          });
        },
      });
    }

    cy.viewport('iphone-8');
    visitAsSafari('/setup');
    cy.get('.app-install')
      .should('contain.text', 'TRIADA')
      .and('contain.text', 'Añadir a pantalla de inicio');
    cy.contains('.app-install button', 'Instalar').should('not.exist');
    cy.get('.app-install button[aria-label="Cerrar"]').click();
    cy.get('.app-install').should('not.exist');
    visitAsSafari('/setup?revisit');
    cy.get('.app-shell').should('be.visible');
    cy.get('.app-install').should('not.exist');
  });
});
