/// <reference types="cypress" />

function resetBrowserState(): void {
  cy.visit('/setup', {
    onBeforeLoad: (win: Window) => {
      win.localStorage.clear();
    },
  });

  cy.window().then((win: Window) => {
    return new Cypress.Promise<void>((resolve: () => void) => {
      const request = win.indexedDB.deleteDatabase('triada-web');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  });

  cy.visit('/setup');
}

function createBudget(monthlyIncome: string, split: SplitInput = {}): void {
  setSplit(split);
  cy.get('#income').clear();
  cy.get('#income').type(monthlyIncome);
  cy.contains('button', 'Crear Presupuesto').click();
  cy.url().should('include', '/year');
}

function navTo(label: 'Año' | 'Mes' | 'Ajustes'): void {
  cy.contains('.bottom-nav a', label).click();
}

type SplitInput = Partial<Record<'needs' | 'wants' | 'savings', string>>;

function setSplit(split: SplitInput): void {
  for (const [group, percent] of Object.entries(split)) {
    cy.get(`#split-${group}`).clear();
    cy.get(`#split-${group}`).type(percent);
  }
}

function freezeMidJune(): void {
  cy.clock(new Date(2026, 5, 15, 12).getTime(), ['Date']);
}

function goToMonth(): void {
  navTo('Mes');
  cy.url().should('include', '/month');
}

function openAddExpense(): void {
  cy.get('#bottom-nav-add').click({ force: true });
  cy.contains('#bottom-nav-add-menu [role="menuitem"]', 'Agregar Gasto').click();
  cy.url().should('include', '/month');
  cy.get('.expense-sheet:visible').should('be.visible');
}

function submitAddExpense(): void {
  cy.get('#expense-submit', { timeout: 10000 }).click({ force: true });
  cy.get('.expense-sheet').should('not.exist');
}

function expectEdgeToEdgeTransactionSheet(): void {
  cy.get('.transaction-sheet').should(($sheet) => {
    const sheet = $sheet[0]!;
    const viewport = sheet.ownerDocument.documentElement;
    const rect = sheet.getBoundingClientRect();
    expect(rect.left, 'left edge').to.be.closeTo(0, 1);
    expect(rect.right, 'right edge').to.be.closeTo(viewport.clientWidth, 1);
    expect(rect.bottom, 'bottom edge').to.be.closeTo(viewport.clientHeight, 1);
    const fields = sheet.querySelector('.transaction-sheet-fields')!;
    expect(fields.scrollWidth, 'fields fit without horizontal overflow').to.equal(fields.clientWidth);
  });
  cy.get('.transaction-sheet .p-dialog-close-button').should('not.exist');
}

function addSavings(amount: string): void {
  openAddExpense();
  cy.get('[data-testid="expense-group-selector"] [data-group="savings"]').click();
  cy.get('#expense-amount').clear().type(amount);
  submitAddExpense();
}

function buildImportSnapshot(): Record<string, unknown> {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const timestamp = now.toISOString();

  return {
    meta: {
      format: 'triada-db-export',
      schemaVersion: 1,
      exportedAt: timestamp,
      appVersion: '0.0.1',
    },
    data: {
      budget_years: [
        {
          id: 'import-year',
          monthly_income: 90000,
          year: currentYear,
          currency: 'EUR',
          created_at: timestamp,
          updated_at: timestamp,
        },
      ],
      budget_months: [
        {
          id: 'import-month',
          budget_year_id: 'import-year',
          month: currentMonth,
          year: currentYear,
          monthly_income: 90000,
          created_at: timestamp,
          updated_at: timestamp,
        },
      ],
      budget_allocations: [
        {
          id: 'import-allocation-needs',
          budget_month_id: 'import-month',
          group: 'needs',
          allocated: 45000,
          spent: 0,
          created_at: timestamp,
          updated_at: timestamp,
        },
        {
          id: 'import-allocation-wants',
          budget_month_id: 'import-month',
          group: 'wants',
          allocated: 27000,
          spent: 0,
          created_at: timestamp,
          updated_at: timestamp,
        },
        {
          id: 'import-allocation-savings',
          budget_month_id: 'import-month',
          group: 'savings',
          allocated: 18000,
          spent: 0,
          created_at: timestamp,
          updated_at: timestamp,
        },
      ],
      budget_expenses: [],
      recurring_expense_rules: [],
      expense_categories: [],
    },
  };
}

function setNetworkOffline() {
  if (Cypress.browser.family !== 'chromium') {
    return cy.wrap(null, { log: false });
  }

  return cy
    .wrap(
      Cypress.automation('remote:debugger:protocol', {
        command: 'Network.enable',
      }),
      { log: false },
    )
    .then(async () => {
      await Cypress.automation('remote:debugger:protocol', {
        command: 'Network.emulateNetworkConditions',
        params: {
          offline: true,
          latency: 0,
          downloadThroughput: -1,
          uploadThroughput: -1,
          connectionType: 'none',
        },
      });
    });
}

function setNetworkOnline() {
  if (Cypress.browser.family !== 'chromium') {
    return cy.wrap(null, { log: false });
  }

  return cy
    .wrap(
      Cypress.automation('remote:debugger:protocol', {
        command: 'Network.enable',
      }),
      { log: false },
    )
    .then(async () => {
      await Cypress.automation('remote:debugger:protocol', {
        command: 'Network.emulateNetworkConditions',
        params: {
          offline: false,
          latency: 0,
          downloadThroughput: -1,
          uploadThroughput: -1,
          connectionType: 'wifi',
        },
      });
    });
}

describe('Budget flow', () => {
  beforeEach(() => {
    resetBrowserState();
  });

  afterEach(() => {
    setNetworkOnline();
  });

  it('registers, moves and deletes a one-off income without changing regular income', () => {
    cy.viewport('iphone-8');
    freezeMidJune();
    createBudget('1800');
    cy.get('[data-testid="year-month-card-6"]').click();
    cy.get('.budget-summary').should('not.contain.text', 'Agregar Gasto');
    cy.get('.budget-summary').should('not.contain.text', 'Registrar ingreso puntual');
    cy.get('#bottom-nav-add').click();
    cy.get('#bottom-nav-add-menu').should(($menu) => {
      const menu = $menu[0]!.getBoundingClientRect();
      const trigger = $menu[0]!.ownerDocument.querySelector('#bottom-nav-add')!.getBoundingClientRect();
      expect(menu.bottom).to.be.lessThan(trigger.top);
      expect(menu.left + menu.width / 2).to.be.closeTo(trigger.left + trigger.width / 2, 2);
      expect(menu.right).to.be.lessThan(375);
    });
    cy.contains('#bottom-nav-add-menu [role="menuitem"]', 'Registrar ingreso puntual').click();
    expectEdgeToEdgeTransactionSheet();
    cy.get('#one-off-date').should(($date) => {
      const date = $date[0]!;
      const description = date.ownerDocument.querySelector('#one-off-description')!;
      const field = date.getBoundingClientRect();
      const reference = description.getBoundingClientRect();
      expect(field.left).to.be.closeTo(reference.left, 1);
      expect(field.right).to.be.closeTo(reference.right, 1);
      expect(field.height).to.be.closeTo(reference.height, 1);
      expect(date.ownerDocument.defaultView!.getComputedStyle(date).appearance).to.equal('none');
    });
    cy.get('.transaction-sheet').should('have.attr', 'aria-labelledby', 'one-off-amount-sheet-title');
    cy.contains('.transaction-sheet h2', 'Nuevo ingreso puntual').should('be.visible');
    cy.focused().should('have.id', 'one-off-amount');
    cy.get('#one-off-description').type('Venta del PC').should('have.value', 'Venta del PC');
    cy.get('#one-off-amount').type('450');
    cy.get('[data-testid="income-share-savings"]').should('contain.text', '90');
    cy.get('#one-off-custom-split').click().should('have.attr', 'aria-expanded', 'true');
    setSplit({ needs: '0', wants: '0', savings: '100' });
    expectEdgeToEdgeTransactionSheet();
    cy.get('[data-testid="income-share-savings"]').should('contain.text', '450');
    cy.get('#save-one-off-income').should('have.attr', 'type', 'submit');
    cy.get('#save-one-off-income').should('contain.text', 'Guardar ingreso');
    cy.get('#save-one-off-income').click();
    cy.get('[data-testid="one-off-income-list"]').should('contain.text', 'Venta del PC');
    cy.reload();
    cy.get('[data-testid="one-off-income-list"]').should('contain.text', 'Venta del PC');
    navTo('Año');
    cy.get('[data-testid="year-month-card-6"] .month-card-income').should('contain.text', '2.250,00');
    cy.get('[data-testid="year-month-card-6"]').click();
    cy.get('[data-testid="edit-one-off-income"]').click();
    cy.contains('.transaction-sheet h2', 'Editar ingreso puntual').should('be.visible');
    cy.get('#one-off-date').type('2026-07-01').should('have.value', '2026-07-01');
    cy.contains('.transaction-sheet header', 'julio de 2026').should('be.visible');
    cy.get('#save-one-off-income').click();
    cy.get('[data-testid="one-off-income-list"]').should('not.exist');
    navTo('Año');
    cy.get('[data-testid="year-month-card-6"] .month-card-income').should('contain.text', '1.800,00');
    cy.get('[data-testid="year-month-card-7"] .month-card-income').should('contain.text', '2.250,00');
    cy.get('[data-testid="year-month-card-7"]').click();
    cy.get('[data-testid="delete-one-off-income"]').click();
    cy.get('#confirm-delete-one-off-income').click();
    cy.get('[data-testid="one-off-income-list"]').should('not.exist');
  });

  it('logs and survives a failed month reload after saving a one-off income', () => {
    createBudget('1800');
    goToMonth();
    cy.get('#bottom-nav-add').click();
    cy.contains('#bottom-nav-add-menu [role="menuitem"]', 'Registrar ingreso puntual').click();
    cy.get('#one-off-description').type('Venta del PC');
    cy.get('#one-off-amount').type('450');
    cy.window().then((win) => {
      cy.spy(win.console, 'error').as('consoleError');
      const getAll = win.IDBIndex.prototype.getAll;
      cy.stub(win.IDBIndex.prototype, 'getAll').callsFake(function (
        this: IDBIndex,
        ...args: Parameters<IDBIndex['getAll']>
      ) {
        if (this.objectStore.name === 'one_off_incomes') throw new Error('read blocked');
        return getAll.apply(this, args);
      });
    });
    cy.get('#save-one-off-income').click();
    cy.get('@consoleError').should('have.been.calledWith', 'Failed to load month data:');
    cy.get('.transaction-sheet').should('not.exist');
    cy.get('.budget-summary').should('be.visible');
  });

  it('slides the transaction sheet up from below the viewport on mobile', () => {
    cy.viewport('iphone-8');
    cy.then(() => Cypress.automation('remote:debugger:protocol', {
      command: 'Emulation.setEmulatedMedia',
      params: { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] },
    }));
    createBudget('1800');
    const openingFrames: number[] = [];
    cy.document().then((doc) => {
      expect(doc.defaultView!.matchMedia('(prefers-reduced-motion: reduce)').matches).to.be.false;
      doc.addEventListener('animationstart', (event) => {
        const panel = event.target as HTMLElement;
        if (panel.matches('.transaction-sheet')) {
          openingFrames.push(panel.getBoundingClientRect().bottom - doc.documentElement.clientHeight);
        }
      });
    });
    openAddExpense();
    cy.get('.transaction-sheet').should(() => expect(openingFrames[0]).to.be.greaterThan(20));
    expectEdgeToEdgeTransactionSheet();
    cy.then(() => Cypress.automation('remote:debugger:protocol', {
      command: 'Emulation.setEmulatedMedia', params: { features: [] },
    }));
  });
  it('should keep the add menu above the pending update banner', () => {
    cy.viewport('iphone-8');
    createBudget('1800');
    cy.get('.app-shell').then(($shell) => {
      const shell = $shell[0]!;
      const banner = shell.ownerDocument.createElement('div');
      for (const name of shell.getAttributeNames().filter((attr) => attr.startsWith('data-v-'))) {
        banner.setAttribute(name, '');
      }
      banner.className = 'app-update app-update--nav';
      banner.style.height = '4rem';
      shell.parentElement!.append(banner);
      expect(shell.ownerDocument.defaultView!.getComputedStyle(banner).position).to.equal('fixed');
    });
    cy.get('#bottom-nav-add').click();
    cy.get('#bottom-nav-add-menu [role="menuitem"]').should(($items) => {
      expect($items).to.have.length(2);
      for (const item of Array.from($items)) {
        const rect = item.getBoundingClientRect();
        const top = item.ownerDocument.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        expect(item.contains(top), item.textContent ?? '').to.equal(true);
      }
    });
  });

  it('should create a budget in setup and land on the year view', () => {
    createBudget('1000');

    cy.contains('Resumen anual').should('be.visible');
    cy.contains('Ingreso anual planificado').should('be.visible');
    cy.contains('12.000,00 €').should('be.visible');
    cy.contains('Necesidades').should('be.visible');
    cy.contains('Gastos personales').should('be.visible');
    cy.contains('Ahorro e inversión').should('be.visible');
  });

  it('should show the bottom navigation on the app screens but not on setup', () => {
    createBudget('1000');

    cy.get('.bottom-nav').should('be.visible');
    cy.get('#bottom-nav-add').should('be.visible');

    goToMonth();
    cy.get('.bottom-nav').should('be.visible');

    navTo('Ajustes');
    cy.url().should('include', '/settings');
    cy.get('.bottom-nav').should('be.visible');
  });

  it('should lock the viewport so an installed PWA cannot pinch-zoom', () => {
    cy.document().then((doc) => {
      const viewport = doc.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
      expect(viewport).to.contain('user-scalable=no');
      expect(viewport).to.contain('maximum-scale=1');
    });
    cy.get('html').should('have.css', 'touch-action', 'pan-x pan-y');
  });

  it('should redirect / to the year view when a budget exists', () => {
    createBudget('1500');

    cy.visit('/');
    cy.url().should('include', '/year');
    cy.contains('18.000,00 €').should('be.visible');
  });

  it('should keep data after page reload', () => {
    createBudget('2500');

    cy.reload();

    cy.url().should('include', '/year');
    cy.contains('30.000,00 €').should('be.visible');
  });

  it('should redirect from setup to the year view when a budget already exists', () => {
    createBudget('1750');

    cy.visit('/setup');

    cy.url().should('include', '/year');
    cy.contains('21.000,00 €').should('be.visible');
  });

  it('should request a numeric keypad for the income field', () => {
    cy.get('#income').should('have.attr', 'inputmode', 'decimal');
    cy.get('#income').should('not.have.attr', 'type', 'number');
  });

  it('should keep create action disabled for invalid income values', () => {
    cy.contains('button', 'Crear Presupuesto').should('be.disabled');

    for (const value of ['0', '-1', 'abc', '12abc', '.', '1e5']) {
      cy.get('#income').clear();
      cy.get('#income').type(value);
      cy.contains('button', 'Crear Presupuesto').should('be.disabled');
    }

    cy.get('#income').clear();
    cy.get('#income').type('1500');
    cy.contains('button', 'Crear Presupuesto').should('be.enabled');
  });

  it('should default setup selectors to Spanish and Euro', () => {
    cy.get('#language').should('have.value', 'es');
    cy.get('#currency').should('have.value', 'EUR');
  });

  it('should render floored 50/30/20 preview values for decimal inputs', () => {
    cy.get('#income').clear();
    cy.get('#income').type('1000.55');

    cy.contains('Desglose del presupuesto').should('be.visible');
    cy.contains('500,27 €').should('be.visible');
    cy.contains('300,16 €').should('be.visible');
    cy.contains('200,11 €').should('be.visible');
  });

  it('should re-allocate the preview when the split is edited', () => {
    cy.get('#income').clear();
    cy.get('#income').type('1000');

    setSplit({ needs: '60', wants: '25', savings: '15' });

    cy.contains('600,00 €').should('be.visible');
    cy.contains('250,00 €').should('be.visible');
    cy.contains('150,00 €').should('be.visible');
  });

  it('should persist selected locale after reload', () => {
    cy.get('#language').select('English');
    cy.contains('Welcome to Triada').should('be.visible');
    cy.contains('button', 'Create Budget').should('be.visible');

    cy.reload();

    cy.contains('Welcome to Triada').should('be.visible');
    cy.contains('button', 'Create Budget').should('be.visible');
  });

  it('should render the selected currency on the month view after setup', () => {
    cy.get('#currency').select('€ - Euro');

    createBudget('1000');
    goToMonth();

    cy.contains('Ingreso Mensual').should('be.visible');
    cy.contains('1.000,00 €').should('be.visible');
  });

  it('should add an expense from the FAB and persist it after reload', () => {
    cy.viewport(320, 700);
    freezeMidJune();
    createBudget('1000');

    openAddExpense();
    cy.get('[data-testid="expense-group-selector"]').should(($row) => {
      const buttons = Array.from($row[0]!.querySelectorAll('button'));
      const bounds = $row[0]!.getBoundingClientRect();
      expect(buttons).to.have.length(3);
      for (const button of buttons) {
        const rect = button.getBoundingClientRect();
        expect(rect.top).to.be.closeTo(buttons[0]!.getBoundingClientRect().top, 1);
        expect(rect.right).to.be.at.most(bounds.right + 1);
      }
    });
    cy.get('#expense-date')
      .should('have.value', '2026-06-15')
      .and('have.attr', 'min', '2026-06-01')
      .and('have.attr', 'max', '2026-06-30');
    cy.get('#expense-amount').should('not.be.disabled');
    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('100.50');
    cy.get('.expense-date-error').should('not.exist');
    cy.get('#expense-date').type('2026-07-01');
    cy.get('.expense-date-error').should('be.visible');
    cy.get('#expense-submit').should('be.disabled');
    cy.get('#expense-date').type('2026-06-03');
    cy.get('.expense-date-error').should('not.exist');
    cy.get('input[placeholder="Describe este gasto"]').type('Supermercado semanal');
    submitAddExpense();

    cy.contains('100,50 €').should('be.visible');

    cy.reload();

    cy.contains('100,50 €').should('be.visible');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('.expense-history-item', 'Supermercado semanal')
      .find('.expense-history-date')
      .should('have.text', '3 jun 2026');
  });

  it('should save an expense once when the sheet is submitted twice in a row', () => {
    createBudget('1000');

    openAddExpense();
    cy.get('#expense-amount').type('12');
    cy.get('.transaction-sheet-form').then(($form) => {
      const form = $form[0] as HTMLFormElement;
      form.requestSubmit();
      form.requestSubmit();
    });
    cy.get('.expense-sheet').should('not.exist');
    cy.reload();
    cy.get('.group-display[data-group="needs"]').click();
    cy.get('.expense-history-item').should('have.length', 1);
  });

  it('should apply recurring expense from current month to future months', () => {
    freezeMidJune();
    createBudget('1000');

    openAddExpense();
    cy.get('#expense-amount').should('not.be.disabled');
    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('50');
    cy.get('input[placeholder="Describe este gasto"]').type('Renta fija');
    cy.get('#expense-recurring').check({ force: true });
    cy.get('#expense-recurring').should('be.checked');
    submitAddExpense();

    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.get('.budget-summary .triad-ring-caption').should('have.text', 'Registrado');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '50,00 €');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('.expense-history-item', 'Renta fija')
      .find('.expense-history-recurring')
      .should('have.text', 'Recurrente');
  });

  it('should distinguish an exact monthly limit from an excess and link to the affected card', () => {
    cy.viewport('iphone-8');
    createBudget('1000');
    goToMonth();
    const needsCard = '.group-display[data-group="needs"]';

    openAddExpense();
    cy.get('#expense-amount').clear().type('500');
    submitAddExpense();

    cy.get(needsCard).should('contain.text', '100%').and('contain.text', 'Restante');
    cy.get('.budget-overages').should('not.exist');

    openAddExpense();
    cy.get('#expense-amount').clear().type('0.01');
    submitAddExpense();

    cy.get(needsCard).should('contain.text', '>100%').and('contain.text', 'Exceso');
    cy.get(`${needsCard} .group-percentage`).should('have.css', 'color', 'rgb(255, 255, 255)');
    cy.get(`${needsCard} .amount-value--flag`).should('have.css', 'color', 'rgb(180, 35, 42)');
    const overageAlert = () => cy.contains('.budget-overages button', '0,01 € de exceso');
    overageAlert().should('not.have.attr', 'aria-controls');
    overageAlert().click();
    cy.focused().should('match', needsCard);
    cy.get(needsCard).should(($card) => {
      const card = $card[0]!;
      expect(card.getBoundingClientRect().top).to.be.within(
        0,
        card.ownerDocument.defaultView!.innerHeight,
      );
    });
  });

  it('should link an annual excess to the annual group card', () => {
    createBudget('1000');
    openAddExpense();
    cy.get('#expense-amount').clear().type('8040');
    submitAddExpense();
    navTo('Año');

    cy.contains('.budget-overages button', '2.040,00 € de exceso').click();
    cy.focused().should('match', '.group-display[data-group="needs"]');
    cy.get('[data-testid="annual-group-needs"]').should('contain.text', '134%');
  });

  it('should alert on spending without an allocation and omit the percentage', () => {
    createBudget('1000', { needs: '0', wants: '80' });

    openAddExpense();
    cy.get('#expense-amount').clear().type('25');
    submitAddExpense();

    cy.contains('.budget-overages button', 'Necesidades · 25,00 € de exceso').should('be.visible');
    cy.get('.group-display[data-group="needs"] .group-percentage').should('have.text', 'Sin asignación');
  });

  it('should show saving without a goal as extra instead of an excess', () => {
    createBudget('1000', { savings: '0', wants: '50' });
    goToMonth();
    const savingsCard = '.group-display[data-group="savings"]';

    addSavings('25');

    cy.get(`${savingsCard} .group-percentage`).should('have.text', 'Sin asignación');
    cy.get(savingsCard)
      .should('contain.text', 'Aportado')
      .and('contain.text', 'Extra')
      .and('not.have.class', 'is-over');
    cy.get('.budget-overages').should('not.exist');
  });

  it('should present savings as a goal in both month and year', () => {
    createBudget('1000');
    const savingsCard = '.group-display[data-group="savings"]';
    cy.get(savingsCard).should('contain.text', 'Objetivo').and('contain.text', 'Por aportar');
    goToMonth();
    addSavings('50');

    cy.contains(`${savingsCard} .amount-cell`, 'Objetivo').should('contain.text', '200,00 €');
    cy.contains(`${savingsCard} .amount-cell`, 'Aportado').should('contain.text', '50,00 €');
    cy.contains(`${savingsCard} .amount-cell`, 'Por aportar').should('contain.text', '150,00 €');
    cy.get(`${savingsCard} .amount-cell`).last().find('.amount-value')
      .should('have.css', 'color', 'rgb(20, 20, 15)');

    for (const [amount, percent, balanceLabel, balanceColor] of [
      ['150', '100%', 'Por aportar', 'rgb(20, 20, 15)'],
      ['20', '110%', 'Extra', 'rgb(21, 122, 84)'],
    ]) {
      addSavings(amount);

      cy.get(`${savingsCard} .group-percentage`)
        .should('have.text', percent)
        .and('have.css', 'color', 'rgb(21, 122, 84)');
      cy.contains(`${savingsCard} .amount-cell`, balanceLabel).find('.amount-value')
        .should('have.css', 'color', balanceColor);
    }
  });

  it('should add an expense to the month in view and back-fill a recurring one from there', () => {
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1200');
    goToMonth();

    cy.get('.month-selector .p-button').eq(0).click({ force: true });

    openAddExpense();
    expectEdgeToEdgeTransactionSheet();
    cy.contains('.transaction-sheet h2', 'Nuevo gasto').should('be.visible');
    cy.get('#expense-submit').should('contain.text', 'Guardar gasto');

    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('90');
    cy.get('input[placeholder="Describe este gasto"]').type('Alquiler');
    cy.get('#expense-recurring').check({ force: true });
    submitAddExpense();

    cy.contains('.group-display', '90,00 €').should('be.visible');

    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.contains('.group-display', '90,00 €').should('be.visible');

    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.contains('.group-display', '90,00 €').should('be.visible');

    cy.get('.month-selector .p-button').eq(0).click({ force: true });
    cy.get('.month-selector .p-button').eq(0).click({ force: true });
    cy.get('.month-selector .p-button').eq(0).click({ force: true });
    cy.contains('.group-display', '90,00 €').should('not.exist');
  });

  it('should validate the edit-monthly-income field with a numeric keypad', () => {
    createBudget('1000');
    goToMonth();

    cy.get('#edit-monthly-income').click();
    cy.get('#monthly-income-edit-input').should('have.attr', 'inputmode', 'decimal');
    cy.get('#monthly-income-edit-input').should('not.have.attr', 'type', 'number');

    for (const value of ['0', 'abc', '-5']) {
      cy.get('#monthly-income-edit-input').clear();
      cy.get('#monthly-income-edit-input').type(value);
      cy.contains('.p-dialog:visible button', 'Guardar').should('be.disabled');
    }

    cy.get('#monthly-income-edit-input').clear();
    cy.get('#monthly-income-edit-input').type('1500,50');
    cy.contains('.p-dialog:visible button', 'Guardar').should('be.enabled');
  });

  it('should update monthly income from selected month to future months only', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();

    cy.get('.month-selector .p-button').last().click({ force: true });

    cy.get('#edit-monthly-income').click();
    cy.get('#monthly-income-edit-input').clear();
    cy.get('#monthly-income-edit-input').type('1200');
    cy.contains('.p-dialog:visible button', 'Guardar').click();

    cy.contains('1.200,00 €').should('be.visible');
    cy.contains('600,00 €').should('be.visible');

    cy.get('.month-selector .p-button').eq(0).click({ force: true });
    cy.contains('1.000,00 €').should('be.visible');
  });

  it('should show the annual summary and navigate between year and month', () => {
    createBudget('1000');

    const currentMonth = new Date().getMonth() + 1;

    cy.contains('Resumen anual').should('be.visible');
    cy.contains('Ingreso anual planificado').should('be.visible');
    cy.contains('12.000,00 €').should('be.visible');

    cy.get('[data-testid^="year-month-card-"]').should('have.length', 12);
    cy.get('[data-testid="annual-group-needs"]').should('contain', '6.000,00 €');
    cy.get('[data-testid="annual-group-wants"]').should('contain', '3.600,00 €');
    cy.get('[data-testid="annual-group-savings"]').should('contain', '2.400,00 €');

    cy.get(`[data-testid="year-month-card-${currentMonth}"]`).click();
    cy.url().should('include', '/month');
    cy.contains('Ingreso Mensual').should('be.visible');
    cy.contains('1.000,00 €').should('be.visible');

    navTo('Año');
    cy.url().should('include', '/year');
    cy.contains('Resumen anual').should('be.visible');
  });

  it('should surface year insights once expenses exist', () => {
    createBudget('1000');

    openAddExpense();
    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('120');
    submitAddExpense();

    navTo('Año');
    cy.url().should('include', '/year');

    cy.contains('Gasto por mes').should('be.visible');
    cy.contains('Categorías con más gasto').should('be.visible');
    cy.get('[aria-label="year-top-categories"]').should('contain', 'Vivienda');
    cy.get('[aria-label="year-top-categories"]').should('contain', '120,00 €');
  });

  it('should render the month view while offline after service worker activation', () => {
    createBudget('1300');
    goToMonth();

    cy.reload();
    cy.window().its('navigator.serviceWorker.controller').should('exist');

    setNetworkOffline();

    cy.visit('/month');
    cy.url().should('include', '/month');
    cy.contains('Ingreso Mensual').should('be.visible');
    cy.contains('1.300,00 €').should('be.visible');
  });

  it('should create, edit, and delete a custom category from category manager', () => {
    createBudget('1000');

    openAddExpense();

    cy.get('[data-testid="open-manage-categories"]').click({ force: true });
    cy.contains('.p-dialog-title', 'Gestionar categorías').should('be.visible');

    cy.get('[data-testid="new-category-name-input"]').type('Mascotas');
    cy.get('[data-testid="add-category-submit"]').click();
    cy.contains('Categoría creada').should('be.visible');

    cy.contains('[data-testid^="category-row-"]', 'Mascotas').should('be.visible');
    cy.contains('[data-testid^="category-row-"]', 'Mascotas')
      .find('[data-testid^="edit-category-"]')
      .click({ force: true });

    cy.contains('.p-dialog-title', 'Editar categoría').should('be.visible');
    cy.contains('.p-dialog-title', 'Editar categoría')
      .parents('.p-dialog')
      .first()
      .within(() => {
        cy.get('input').first().click({ force: true });
        cy.get('input').first().type('{selectall}Mascotas y vet', { force: true });
        cy.get('input').first().should('contain.value', 'Mascotas y vet');
        cy.get('#save-category-name').should('not.be.disabled');
        cy.get('#save-category-name').click({ force: true });
      });
    cy.contains('Categoría actualizada').should('be.visible');
    cy.contains('[data-testid^="category-row-"]', 'Mascotas y vet').should('be.visible');

    cy.contains('[data-testid^="category-row-"]', 'Mascotas y vet')
      .find('[data-testid^="delete-category-"]')
      .click();
    cy.contains('.p-dialog-title', 'Eliminar categoría').should('be.visible');
    cy.get('#confirm-category-delete').click();

    cy.contains('Categoría eliminada').should('be.visible');
    cy.contains('[data-testid^="category-row-"]', 'Mascotas y vet').should('not.exist');
  });

  it('should change the language from settings and persist it', () => {
    createBudget('1000');
    navTo('Ajustes');
    cy.url().should('include', '/settings');

    cy.get('#settings-language').select('English');
    cy.contains('.bottom-nav a', 'Year').should('be.visible');

    cy.reload();
    cy.contains('.bottom-nav a', 'Year').should('be.visible');
  });

  it('should export backup and import a snapshot replacing current data from settings', () => {
    createBudget('1000');
    navTo('Ajustes');
    cy.url().should('include', '/settings');

    let createObjectUrlCallCount = 0;
    let downloadClickCallCount = 0;

    cy.window().then((win) => {
      cy.stub(win.URL, 'createObjectURL').callsFake(() => {
        createObjectUrlCallCount += 1;
        return 'blob:triada-test';
      });
      cy.stub(win.HTMLAnchorElement.prototype, 'click').callsFake(() => {
        downloadClickCallCount += 1;
      });
    });

    cy.get('#settings-export').click();

    cy.then(() => {
      expect(createObjectUrlCallCount).to.eq(1);
      expect(downloadClickCallCount).to.eq(1);
    });
    cy.contains('Respaldo exportado correctamente.').should('be.visible');

    const snapshot = buildImportSnapshot();

    cy.get('input[type="file"]').selectFile(
      {
        contents: Cypress.Buffer.from(JSON.stringify(snapshot)),
        fileName: 'triada-import.json',
        mimeType: 'application/json',
      },
      { force: true },
    );

    cy.contains('.p-dialog:visible', 'reemplazara toda tu base de datos').should('be.visible');
    cy.get('#settings-import-confirm').click();

    cy.contains('Respaldo importado correctamente.').should('be.visible');
    cy.url().should('include', '/year');
    cy.contains('900,00 €').should('be.visible');
    cy.contains('1.000,00 €').should('not.exist');
  });
});
