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
  cy.contains('#bottom-nav-add-menu [role="menuitem"]', 'Registrar gasto').click();
  cy.url().should('include', '/month');
  cy.get('.expense-sheet:visible').should('be.visible');
}

function submitAddExpense(): void {
  cy.get('#expense-submit', { timeout: 10000 }).click({ force: true });
  cy.get('.expense-sheet').should('not.exist');
}

function openAddOneOffIncome(): void {
  cy.get('#bottom-nav-add').click();
  cy.contains('#bottom-nav-add-menu [role="menuitem"]', 'Registrar ingreso').click();
}

function openRecurringExpenses(): void {
  navTo('Año');
  cy.contains('.section-heading', 'Gastos recurrentes').should('be.visible');
}

function openOneOffIncomes(): void {
  cy.get('#manage-one-off-incomes').click();
  cy.contains('.p-dialog', 'Ingresos puntuales').should('be.visible');
}

function openEditMonthlyIncome(): void {
  cy.get('#edit-monthly-income').click();
  cy.get('#monthly-income-edit-input-sheet-title').should('have.text', 'Editar nómina');
}

function pickMonth(fieldId: string, label: string): void {
  cy.get(`#${fieldId}`).click();
  cy.contains('.p-datepicker-month', label).click();
  cy.get('.p-datepicker-panel').should('not.exist');
}

function addRecurringExpense(amount: string, description: string, date: string): void {
  openAddExpense();
  cy.get('#expense-repeat').type('1');
  cy.get('#expense-amount').clear().type(amount);
  cy.get('#expense-description').type(description);
  cy.get('#expense-date').type(date);
  submitAddExpense();
}

function openHistoryAction(description: string, icon: 'pencil' | 'trash'): void {
  cy.get('.group-display[data-group="needs"]').click();
  cy.contains('[data-testid="expense"]', description).find(`.pi-${icon}`).closest('button').click();
}

function expectMonthSpent(month: number, amount: string): void {
  cy.visit(`/month?year=2026&month=${month}`);
  cy.get('.budget-summary .triad-ring-value').should('have.text', amount);
}

function expectEdgeToEdgeSheet(selector: string): void {
  cy.get(selector).should(($sheet) => {
    const sheet = $sheet[0]!;
    const viewport = sheet.ownerDocument.documentElement;
    const rect = sheet.getBoundingClientRect();
    expect(rect.left, 'left edge').to.be.closeTo(0, 1);
    expect(rect.right, 'right edge').to.be.closeTo(viewport.clientWidth, 1);
    expect(rect.bottom, 'bottom edge').to.be.closeTo(viewport.clientHeight, 1);
  });
}

function expectEdgeToEdgeTransactionSheet(): void {
  expectEdgeToEdgeSheet('.transaction-sheet');
  cy.get('.transaction-sheet-fields').should(($fields) => {
    const fields = $fields[0]!;
    expect(fields.scrollWidth, 'fields fit without horizontal overflow').to.equal(fields.clientWidth);
  });
  cy.get('.transaction-sheet .p-dialog-close-button').should('not.exist');
}

function addSavings(amount: string): void {
  openAddExpense();
  cy.get('#expense-category').click();
  cy.get('[data-category-id="emergency_fund"]').click();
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
    cy.contains('#bottom-nav-add-menu [role="menuitem"]', 'Registrar ingreso').click();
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
    cy.get('label[for="one-off-description"]').should('contain.text', 'obligatorio');
    cy.get('#one-off-description').should('have.attr', 'required');
    cy.get('#one-off-description')
      .should('have.attr', 'placeholder', 'Escribe un concepto')
      .type('Venta del PC')
      .should('have.value', 'Venta del PC');
    cy.get('#one-off-amount').type('450');
    cy.get('[data-testid="income-share-savings"]').should('contain.text', '90');
    cy.get('#one-off-custom-split').click().should('have.attr', 'aria-expanded', 'true');
    setSplit({ needs: '0', wants: '0', savings: '100' });
    expectEdgeToEdgeTransactionSheet();
    cy.get('[data-testid="income-share-savings"]').should('contain.text', '450');
    cy.get('#save-one-off-income').should('have.attr', 'type', 'submit');
    cy.get('#save-one-off-income').should('contain.text', 'Guardar ingreso');
    cy.get('#save-one-off-income').click();
    cy.get('.income-panel, .income-row').should('not.exist');
    cy.get('#manage-one-off-incomes')
      .should('have.attr', 'aria-label', 'Editar ingresos puntuales (450,00 €)')
      .within(() => {
        cy.get('.budget-hero-source-label').should('have.text', 'Puntuales (1)');
        cy.get('strong').should('have.text', '450,00 €');
        cy.get('.pi-pencil').should('be.visible');
      });
    cy.get('.budget-hero-sources strong').should(($amounts) => {
      const [salary, oneOff] = [...$amounts].map((amount) => amount.getBoundingClientRect());
      expect(oneOff!.right, 'amounts aligned').to.be.closeTo(salary!.right, 1);
      expect(oneOff!.top - salary!.top, 'lines close together').to.be.at.most(32);
    });
    cy.viewport(390, 844);
    cy.get('.budget-hero-head').should(($head) => {
      const title = $head.find('.budget-hero-title')[0]!.getBoundingClientRect();
      const sources = $head.find('.budget-hero-sources')[0]!.getBoundingClientRect();
      expect(sources.left, 'income lines on the right').to.be.greaterThan(title.right);
      expect(sources.top, 'beside the figure').to.be.lessThan(title.bottom);
    });
    openOneOffIncomes();
    cy.get('[data-testid="one-off-income-list"]')
      .should('have.css', 'border-top-style', 'solid')
      .and('not.have.css', 'box-shadow', 'none');
    cy.contains('[data-testid="one-off-income"]', 'Venta del PC')
      .find('.movement-amount')
      .should('have.text', '450,00 €')
      .and('have.css', 'color', 'rgb(20, 20, 15)')
      .and('have.css', 'font-weight', '400');
    cy.get('.p-dialog-close-button').click();
    cy.get('.budget-hero-label').should('have.text', 'Ingresos mensuales');
    cy.get('.budget-hero-income').should('have.text', '2.250,00 €');
    cy.contains('Habitual:').should('not.exist');
    cy.get('#edit-monthly-income')
      .should('contain.text', '1.800,00 €')
      .and('have.attr', 'aria-label', 'Editar nómina (1.800,00 €)');
    openEditMonthlyIncome();
    cy.get('#monthly-income-edit-input').should('have.value', '1800.00');
    cy.contains('.transaction-sheet button', 'Cancelar').click();
    cy.reload();
    cy.get('#manage-one-off-incomes').should('contain.text', '450,00 €');
    navTo('Año');
    cy.get('[data-testid="year-month-card-6"] .month-card-income').should('contain.text', '2.250,00');
    cy.get('[data-testid="year-month-card-6"]').click();
    openOneOffIncomes();
    cy.get('[data-testid="edit-one-off-income"]').click();
    cy.get('[data-testid="one-off-income-list"]').should('not.exist');
    cy.contains('.transaction-sheet h2', 'Editar ingreso puntual').should('be.visible');
    cy.get('#one-off-date').type('2026-07-01').should('have.value', '2026-07-01');
    cy.get('#save-one-off-income').click();
    cy.get('#manage-one-off-incomes').should('not.exist');
    navTo('Año');
    cy.get('[data-testid="year-month-card-6"] .month-card-income').should('contain.text', '1.800,00');
    cy.get('[data-testid="year-month-card-7"] .month-card-income').should('contain.text', '2.250,00');
    cy.get('[data-testid="year-month-card-7"]').click();
    openOneOffIncomes();
    cy.get('[data-testid="delete-one-off-income"]').click();
    cy.get('#confirm-delete-one-off-income').click();
    cy.get('#manage-one-off-incomes').should('not.exist');
  });

  it('logs and survives a failed month reload after saving a one-off income', () => {
    createBudget('1800');
    goToMonth();
    openAddOneOffIncome();
    cy.get('#one-off-description').type('Venta del PC');
    cy.get('#one-off-amount').type('450');
    cy.window().then((win) => {
      cy.spy(win.console, 'error').as('consoleError');
      let saved = false;
      const put = win.IDBObjectStore.prototype.put;
      cy.stub(win.IDBObjectStore.prototype, 'put').callsFake(function (
        this: IDBObjectStore,
        ...args: Parameters<IDBObjectStore['put']>
      ) {
        if (this.name === 'one_off_incomes') saved = true;
        return put.apply(this, args);
      });
      const getAll = win.IDBIndex.prototype.getAll;
      cy.stub(win.IDBIndex.prototype, 'getAll').callsFake(function (
        this: IDBIndex,
        ...args: Parameters<IDBIndex['getAll']>
      ) {
        if (saved && this.objectStore.name === 'one_off_incomes') throw new Error('read blocked');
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
      expect(Array.from($items, (item) => item.textContent?.trim())).to.deep.equal([
        'Registrar gasto',
        'Registrar ingreso',
      ]);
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

  it('spaces every card with the same scale on year, month and settings', () => {
    cy.viewport(390, 844);
    createBudget('2540');
    const box = (selector: string, index = 0) =>
      cy.document().then((doc) => doc.querySelectorAll(selector)[index]!.getBoundingClientRect());
    const expectGap = (above: string, below: string, gap: number, belowIndex = 0) =>
      box(above).then((top) =>
        box(below, belowIndex).then((bottom) =>
          expect(Math.round(bottom.top - top.bottom), `${above} → ${below}`).to.equal(gap),
        ),
      );
    const expectPadding = (selector: string) =>
      cy.get(selector).each(($card) => expect($card.css('padding-top'), selector).to.equal('16px'));

    cy.get('.budget-hero').should('be.visible');
    expectGap('.page-header', '.period-switcher', 16);
    expectGap('.period-switcher', '.budget-hero', 16);
    expectGap('.budget-hero', '.group-display', 16);
    expectGap('.group-display', '.group-display', 12, 1);
    expectGap('.groups-section', '.insights-empty, .page-section', 24);
    cy.contains('.section-heading', 'Meses').should('be.visible');
    expectGap('.month-card', '.month-card', 12, 1);
    expectPadding('.budget-hero, .group-display, .month-card');
    cy.get('.page-header h1').then(($title) => {
      const titleSize = $title.css('font-size');
      cy.get('.section-heading').first().then(($heading) => {
        const headingStyle = [$heading.css('font-size'), $heading.css('color')];

        goToMonth();
        expectGap('.period-switcher', '.budget-hero', 16);
        expectGap('.budget-hero', '.group-display', 16);
        expectGap('.group-display', '.group-display', 12, 1);
        expectPadding('.budget-hero, .group-display');
        openAddOneOffIncome();
        cy.get('#one-off-description').type('Venta');
        cy.get('#one-off-amount').type('450');
        cy.get('#save-one-off-income').click();
        cy.get('#manage-one-off-incomes').should('be.visible');
        expectGap('.budget-hero', '.group-display', 16);

        navTo('Ajustes');
        cy.get('.page-header h1').should('have.css', 'font-size', titleSize);
        cy.get('.section-heading').each(($section) =>
          expect([$section.css('font-size'), $section.css('color')]).to.deep.equal(headingStyle),
        );
        expectGap('.page-header', '.settings-section', 16);
        expectGap('.settings-card', '.settings-section', 24, 1);
        expectPadding('.settings-card:not(.settings-card--rows)');
      });
    });
  });

  it('dresses the month header like the year header', () => {
    createBudget('1800');
    const look = ($el: JQuery<HTMLElement>) => {
      const style = getComputedStyle($el[0]!);
      return [style.borderTopWidth, style.borderRadius, style.boxShadow, style.backgroundColor];
    };

    cy.get('.year-switcher').then(($year) => {
      const yearLook = look($year);
      cy.get('.budget-hero').then(($hero) => {
        const yearRing = $hero.find('.budget-hero-ring')[0]!.getBoundingClientRect().width;
        goToMonth();
        cy.contains('h1', 'Presupuesto mensual').should('be.visible');
        cy.get('.budget-hero-label').should('have.text', 'Ingresos mensuales');
        cy.get('.triad-ring-value').should('have.text', '0,00 €');
        cy.get('.triad-ring-sub').should('have.text', '0%');
        cy.get('.month-selector').should(($month) => expect(look($month)).to.deep.equal(yearLook));
        cy.get('.month-selector .p-datepicker-input').should(($input) => {
          const style = getComputedStyle($input[0]!);
          expect(style.borderTopWidth).to.equal('0px');
          expect(style.textAlign).to.equal('center');
          expect(style.fontWeight).to.equal('700');
        });
        cy.get('.budget-hero-ring').should(($ring) =>
          expect($ring[0]!.getBoundingClientRect().width).to.equal(yearRing),
        );
        cy.get('.budget-hero-title').should(($title) => {
          const [label, income] = [...$title.children()].map((child) => child.getBoundingClientRect());
          expect(income!.top - label!.bottom, 'label and figure together').to.be.lessThan(6);
        });
      });
    });
  });

  it('opens the monthly income from the month header and recurring expenses from the year', () => {
    cy.viewport(320, 568);
    createBudget('1800');
    goToMonth();

    cy.get('.budget-hero-income').should('have.text', '1.800,00 €');
    cy.get('button.budget-hero-income').should('not.exist');
    cy.get('#edit-monthly-income')
      .should(($salary) => {
        expect($salary.find('.budget-hero-source-label').text()).to.equal('Nómina');
        expect($salary.find('strong').text()).to.equal('1.800,00 €');
        const label = $salary.find('.budget-hero-source-label')[0]!.getBoundingClientRect();
        const amount = $salary.find('strong')[0]!.getBoundingClientRect();
        expect(amount.left - label.right, 'space after the label').to.be.at.least(4);
        const pencil = $salary.find('.pi-pencil')[0]!.getBoundingClientRect();
        expect(pencil.left - amount.right, 'pencil beside the salary').to.be.within(0, 12);
      })
      .and('have.attr', 'aria-label', 'Editar nómina (1.800,00 €)')
      .find('.pi-pencil')
      .should('be.visible');
    openEditMonthlyIncome();
    cy.contains('.transaction-sheet button', 'Cancelar').click();
    cy.get('.transaction-sheet').should('not.exist');

    cy.get('#manage-recurring').should('not.exist');
    openRecurringExpenses();
    cy.contains('.recurring-empty p', 'No hay gastos recurrentes.').should('be.visible');
    cy.contains('.recurring-empty p', 'Para crear uno, registra un gasto e indica cada cuántos meses se repite.')
      .should('be.visible');
    cy.get('.recurring-empty p').should(($paragraphs) => {
      const [first, second] = [...$paragraphs].map((paragraph) => paragraph.getBoundingClientRect());
      expect(second!.top - first!.bottom, 'space between paragraphs').to.be.at.least(10);
    });
    cy.get('#add-recurring-expense').should('not.exist');
  });

  it('should create a budget in setup and land on the year view', () => {
    cy.contains('Crea tu presupuesto en menos de 60 segundos').should('be.visible');
    createBudget('1000');

    cy.get('.p-toast')
      .should('contain.text', 'Presupuesto creado')
      .and('not.contain.text', String(new Date().getFullYear()));

    cy.contains('h1', 'Presupuesto anual').should('be.visible');
    cy.contains('.budget-hero-label', 'Ingresos anuales').should('be.visible');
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
    cy.contains('Welcome to TRIADA').should('be.visible');
    cy.contains('button', 'Create Budget').should('be.visible');

    cy.reload();

    cy.contains('Welcome to TRIADA').should('be.visible');
    cy.contains('button', 'Create Budget').should('be.visible');
  });

  it('should render the selected currency on the month view after setup', () => {
    cy.get('#currency').select('€ - Euro');

    createBudget('1000');
    goToMonth();

    cy.contains('.budget-hero-label', 'Ingresos mensuales').should('be.visible');
    cy.contains('1.000,00 €').should('be.visible');
  });

  it('creates a budget for a dated one-off movement and does not change the active month', () => {
    freezeMidJune();
    createBudget('1000');
    openAddExpense();
    cy.get('#expense-date').type('2027-02-20');
    cy.get('#expense-amount').type('100');
    cy.get('#expense-description').type('Gasto fuera del año');
    submitAddExpense();
    cy.contains('.p-toast', 'Gasto agregado').should('be.visible');
    cy.location('search').should('include', 'year=2026').and('include', 'month=6');

    openAddOneOffIncome();
    cy.get('#one-off-date').type('2028-03-05');
    cy.get('#one-off-amount').type('200');
    cy.get('#one-off-description').type('Ingreso fuera del año');
    cy.get('#save-one-off-income').click();
    cy.contains('.p-toast', 'Ingreso guardado').should('be.visible');
    cy.location('search').should('include', 'year=2026').and('include', 'month=6');

    navTo('Año');
    cy.get('.year-label').should('have.text', '2026');
    navTo('Ajustes');
    cy.contains('Se aplica desde este mes').should('be.visible');
    goToMonth();
    cy.get('.budget-hero-income').should('contain.text', '1.000,00');

    cy.visit('/month?year=2027&month=2');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('[data-testid="expense"]', 'Gasto fuera del año').should('be.visible');
    cy.contains('[data-testid="expense"] .movement-detail', '20 feb 2027').should('be.visible');
    cy.visit('/month?year=2028&month=3');
    openOneOffIncomes();
    cy.contains('[data-testid="one-off-income"]', 'Ingreso fuera del año').should('be.visible');
  });

  it('continues the same budget into later years without setup', () => {
    cy.viewport(320, 700);
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-30');
    navTo('Año');
    cy.get('.year-label').should('have.text', '2026');

    cy.get('#year-summary-previous-year').click();
    cy.contains('.year-summary-state', 'No hay presupuesto para 2025').should('be.visible');
    cy.get('#year-summary-next-year').click();
    cy.get('.budget-summary').should('be.visible');

    cy.get('#year-summary-next-year').click();
    cy.get('.year-label').should('have.text', '2027');
    cy.get('.month-card-income').should('have.length', 12).each(($income) => {
      expect($income.text()).to.contain('1.000,00');
    });

    cy.get('[data-testid="year-month-card-2"]').click();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '60,00 €');
    cy.get('.budget-summary .triad-ring-sub').should('have.text', '6%');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('[data-testid="expense"] .movement-detail', '28 feb 2027').should('be.visible');
    expectMonthSpent(5, '0,00 €');

    cy.visit('/month?year=2028&month=1');
    cy.get('.budget-hero-income').should('contain.text', '1.000,00');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '60,00 €');
  });

  it('applies the settings split from this month across existing years', () => {
    freezeMidJune();
    createBudget('1000');
    cy.get('#year-summary-next-year').click();
    cy.get('.month-card-income').should('have.length', 12);
    navTo('Ajustes');
    cy.contains('Se aplica desde este mes').should('be.visible');
    setSplit({ needs: '60', wants: '20' });
    cy.get('#settings-split-save').click().should('be.disabled');

    const allocation = '.group-display[data-group="needs"] .amount-cell:first-child .amount-value';
    cy.visit('/month?year=2026&month=5');
    cy.get(allocation).should('have.text', '500,00 €');
    cy.visit('/month?year=2026&month=6');
    cy.get(allocation).should('have.text', '600,00 €');
    cy.visit('/month?year=2027&month=1');
    cy.get(allocation).should('have.text', '600,00 €');
  });

  it('changes the continued monthly income without touching earlier months', () => {
    freezeMidJune();
    createBudget('1000');
    openAddExpense();
    cy.get('#expense-date').type('2027-01-20');
    cy.get('#expense-amount').type('100');
    submitAddExpense();

    cy.visit('/month?year=2027&month=1');
    cy.get('.budget-hero-income').should('contain.text', '1.000,00');
    openEditMonthlyIncome();
    cy.get('#monthly-income-edit-input').clear().type('1200');
    pickMonth('monthly-income-month', 'Mar');
    cy.get('#monthly-income-submit').click();
    cy.get('.transaction-sheet').should('not.exist');
    cy.get('.budget-hero-income').should('contain.text', '1.000,00');
    cy.visit('/month?year=2027&month=3');
    cy.get('.budget-hero-income').should('contain.text', '1.200,00');
  });

  it('should add an expense from the FAB and persist it after reload', () => {
    cy.viewport(320, 700);
    freezeMidJune();
    createBudget('1000');

    openAddExpense();
    cy.get('#expense-category').click().should('have.attr', 'aria-expanded', 'true');
    cy.get('.expense-sheet #expense-category-options h3').should(($groups) => {
      expect(Array.from($groups, (group) => group.textContent?.trim())).to.deep.equal([
        'Necesidades',
        'Gastos personales',
        'Ahorro e inversión',
      ]);
    });
    cy.contains('#expense-category-options button', 'Alimentación').click();
    cy.get('#expense-category').should('have.attr', 'aria-expanded', 'false')
      .and('contain.text', 'Alimentación');
    cy.get('#expense-date').should('have.value', '2026-06-15').and('have.attr', 'required');
    cy.get('#expense-amount').should('not.be.disabled');
    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('100.50');
    cy.get('#expense-date').type('2026-06-03');
    cy.get('label[for="expense-description"]').should('contain.text', 'opcional');
    cy.get('#expense-description')
      .should('have.attr', 'placeholder', 'Escribe un concepto')
      .type('Supermercado semanal');
    submitAddExpense();

    cy.contains('100,50 €').should('be.visible');

    cy.reload();

    cy.contains('100,50 €').should('be.visible');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('[data-testid="expense"]', 'Supermercado semanal')
      .find('.movement-tag[data-tone="category"]')
      .should('have.text', 'Alimentación');
    cy.contains('[data-testid="expense"]', 'Supermercado semanal')
      .find('.movement-detail')
      .should('have.text', '3 jun 2026');
    cy.contains('.p-dialog-title', 'Gastos de Necesidades').should('have.text', 'Gastos de Necesidades');
    cy.viewport(390, 844);
    cy.contains('[data-testid="expense"]', 'Supermercado semanal').should(($item) => {
      expect($item.parent()).to.have.class('movement-list');
      expect($item.find('.movement-amount').text()).to.equal('100,50 €');
      expect($item.find('.movement-amount').css('color'), 'amount in black').to.equal('rgb(20, 20, 15)');
      expect($item.find('.movement-detail').css('color'), 'date muted').to.equal('rgb(107, 106, 95)');
      expect($item.find('.movement-amount').css('font-weight')).to.equal('400');
      expect($item[0]!.getBoundingClientRect().height, 'compact row').to.be.lessThan(100);
    });
    cy.get('.p-dialog:visible .p-dialog-footer').should('not.exist');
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
    cy.get('[data-testid="expense"]').should('have.length', 1);
  });

  it('should apply recurring expense from its next payment to the following ones', () => {
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1000');

    goToMonth();
    openAddExpense();
    cy.get('#expense-repeat').type('1');
    cy.get('#expense-amount').should('not.be.disabled');
    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('50');
    cy.get('#expense-description').type('Renta fija');
    cy.get('#expense-date').should('have.value', '2026-06-15');
    submitAddExpense();

    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.get('.budget-summary .triad-ring-caption').should('have.text', 'Registrado');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '50,00 €');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('[data-testid="expense"]', 'Renta fija')
      .find('.movement-tag[data-tone="repeat"]')
      .should('have.text', 'Cada mes');
    cy.get('.p-dialog:visible .p-dialog-close-button').click();

    openRecurringExpenses();
    cy.contains('[data-testid="recurring-expense"]', 'Cada mes')
      .should('contain.text', 'Próximo pago: 15 jun 2026')
      .and(($row) => {
        const row = $row[0]!;
        const edit = row.querySelector('[data-testid="edit-recurring-expense"]')!;
        const remove = row.querySelector('[data-testid="end-recurring-expense"]')!;
        const style = row.ownerDocument.defaultView!.getComputedStyle(row);
        const rightEdge = row.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
        expect(remove.getBoundingClientRect().right, 'delete aligns to the right edge').to.be.closeTo(rightEdge, 1);
        expect(edit.getBoundingClientRect().right, 'edit precedes delete').to.be.at.most(remove.getBoundingClientRect().left);
        expect(remove.querySelector('.pi-trash'), 'delete uses a trash icon').not.to.equal(null);
      });
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-date').should('not.exist');
    cy.contains('.expense-sheet', 'Desde el 15 jun 2026').should('be.visible');
    cy.get('#expense-also-following').should('not.exist');
    cy.get('#expense-amount').clear().type('75');
    submitAddExpense();
    cy.url().should('include', '/year');
    goToMonth();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '75,00 €');
    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.get('.budget-summary .triad-ring-value').should('have.text', '75,00 €');

    openHistoryAction('Renta fija', 'trash');
    cy.get('#delete-also-following').should('not.be.checked');
    cy.contains('.p-dialog:visible', 'Solo se eliminará el pago del 15 jul 2026.').should('be.visible');
    cy.get('#delete-also-following').check({ force: true });
    cy.contains(
      '.p-dialog:visible',
      'Se eliminarán el pago del 15 jul 2026 y los siguientes. Los anteriores se conservan.',
    ).should('be.visible');
    cy.get('#confirm-expense-delete').should('have.text', 'Eliminar').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
    expectMonthSpent(6, '75,00 €');
    expectMonthSpent(8, '0,00 €');
  });

  it('should end a recurring expense from its next payment and say so', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    cy.get('.month-selector .p-button').first().click({ force: true });
    addRecurringExpense('50', 'Alquiler', '2026-05-01');

    cy.get('.month-selector .p-button').last().click({ force: true });
    openRecurringExpenses();
    cy.contains('[data-testid="recurring-expense"]', 'Próximo pago: 1 jul 2026').should('be.visible');
    cy.get('[data-testid="recurring-expense"]').parent().should('have.class', 'movement-list');
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#delete-also-following').should('not.exist');
    cy.contains('.p-dialog-title', 'Eliminar gasto').should('be.visible');
    cy.contains(
      '.p-dialog:visible',
      'Se eliminarán el pago del 1 jul 2026 y los siguientes. Los anteriores se conservan.',
    ).should('be.visible');
    cy.get('#confirm-expense-delete').should('have.text', 'Eliminar').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');

    expectMonthSpent(5, '50,00 €');
    expectMonthSpent(6, '50,00 €');
    expectMonthSpent(7, '0,00 €');
    expectMonthSpent(8, '0,00 €');
  });

  it('should change or remove a single payment of a recurring expense from its month', () => {
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    cy.visit('/month?year=2026&month=7');
    openHistoryAction('Luz', 'pencil');
    cy.get('#expense-amount').clear().type('85');
    cy.get('#expense-amount').should('have.value', '85');
    cy.get('#expense-also-following').should('not.be.checked');
    cy.contains('.expense-sheet', 'Solo se cambia el pago del 1 jul 2026.').should('be.visible');
    cy.get('#expense-also-following').check({ force: true });
    cy.contains(
      '.expense-sheet',
      'Se cambian el pago del 1 jul 2026 y los siguientes. Los anteriores se conservan.',
    ).should('be.visible');
    cy.get('#expense-also-following').uncheck({ force: true });
    submitAddExpense();

    cy.visit('/month?year=2026&month=8');
    openHistoryAction('Luz', 'trash');
    cy.get('#delete-also-following').should('not.be.checked');
    cy.get('#confirm-expense-delete').should('have.text', 'Eliminar').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');

    expectMonthSpent(6, '60,00 €');
    expectMonthSpent(7, '85,00 €');
    expectMonthSpent(8, '0,00 €');
    expectMonthSpent(9, '60,00 €');
  });

  it('repeats an expense every year and manages it from its next payment', () => {
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    cy.get('.budget-summary').should('be.visible');

    openAddExpense();
    cy.get('#expense-amount').clear().type('600');
    cy.get('#expense-description').type('Seguro');
    cy.get('#expense-date').type('2026-03-10');
    cy.get('#expense-repeat').should('have.value', '0');
    cy.get('#expense-repeat-description').should('have.text', 'No se repite');
    cy.get('[data-testid="repeat-less"]').should('be.disabled');
    cy.get('[data-testid="repeat-more"]').click().click();
    cy.get('#expense-repeat-description').should('have.text', '2 meses');
    cy.get('.repeat-field').should(($field) => {
      const field = $field[0]!;
      const counter = field.querySelector('.repeat-field-counter')!.getBoundingClientRect();
      const text = field.querySelector('.repeat-field-description')!.getBoundingClientRect();
      const middle = field.getBoundingClientRect().left + field.getBoundingClientRect().width / 2;
      expect(counter.right, 'counter on the left half').to.be.at.most(middle + 1);
      expect(text.left, 'description on the right half').to.be.at.least(middle - 1);
      const description = field.querySelector('.repeat-field-description')!;
      const rightHalfCenter = (middle + field.getBoundingClientRect().right) / 2;
      expect(getComputedStyle(description).textAlign, 'description centered').to.equal('center');
      expect(text.left + text.width / 2, 'centered in the right half').to.be.closeTo(rightHalfCenter, 8);
    });
    cy.get('#expense-repeat').clear().type('2.5');
    cy.get('#expense-repeat').should('have.value', '25');
    cy.get('#expense-repeat-description').should('have.text', '2 años y 1 mes');
    cy.get('#expense-repeat').clear().type('12');
    cy.get('#expense-repeat-description').should('have.text', '1 año');
    cy.get('#expense-submit').should('be.enabled');
    expectEdgeToEdgeTransactionSheet();
    submitAddExpense();

    openRecurringExpenses();
    cy.contains('[data-testid="recurring-expense"]', 'Próximo pago: 10 mar 2027')
      .should('contain.text', 'Cada año');
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.contains('.expense-sheet', 'Desde el 10 mar 2027').should('be.visible');
    cy.get('#expense-also-following').should('not.exist');
    cy.get('#expense-amount').clear().type('650');
    submitAddExpense();

    openRecurringExpenses();
    cy.contains('[data-testid="recurring-expense"]', '650,00 €').should('be.visible');
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#delete-also-following').should('not.exist');
    cy.get('#confirm-expense-delete').should('have.text', 'Eliminar').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');

    cy.visit('/month?year=2027&month=3');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
    expectMonthSpent(4, '0,00 €');
    expectMonthSpent(3, '600,00 €');
    openRecurringExpenses();
    cy.contains('.recurring-empty', 'No hay gastos recurrentes').should('be.visible');
    cy.visit('/month?year=2026&month=3');
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('.movement-tag[data-tone="repeat"]', 'Cada año').should('be.visible');
  });

  it('shows the replacement category in the recurring list after deleting the original', () => {
    freezeMidJune();
    createBudget('1000');
    openAddExpense();
    cy.get('#expense-category').click();
    cy.contains('#expense-category-options button', 'Alimentación').click();
    cy.get('#expense-amount').clear().type('600');
    cy.get('#expense-repeat').type('4');
    submitAddExpense();

    openAddExpense();
    cy.get('[data-testid="open-manage-categories"]').click();
    cy.contains('[data-testid^="category-row-"]', 'Alimentación')
      .find('[data-testid^="delete-category-"]')
      .click();
    cy.get('#confirm-category-delete').click();
    cy.contains('.p-toast', 'Categoría eliminada').should('be.visible');
    cy.contains('.p-dialog-footer button', 'Cerrar').click();
    cy.contains('.expense-sheet button', 'Cancelar').click();
    cy.get('.p-dialog').should('not.exist');

    openRecurringExpenses();
    cy.get('[data-testid="recurring-expense"]')
      .should('contain.text', 'Vivienda')
      .and('contain.text', 'Cada 4 meses')
      .and('not.contain.text', 'Alimentación');
  });

  it('opens the expense sheet in a year outside the four-digit range', () => {
    createBudget('1000');

    cy.visit('/month?year=999&month=1');
    cy.get('.budget-empty').should('be.visible');
    openAddExpense();
    cy.contains('.expense-sheet', 'enero de 999').should('be.visible');
  });

  it('should move on to the following payment after removing one from its month', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.get('.period-label input').should('have.value', 'Julio 2026');
    openHistoryAction('Luz', 'trash');
    cy.get('#confirm-expense-delete').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');
    cy.get('.p-dialog').should('have.length', 1).find('.p-dialog-close-button').click();

    openRecurringExpenses();
    cy.contains('[data-testid="recurring-expense"]', 'Próximo pago: 1 ago 2026').should('be.visible');
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#confirm-expense-delete').click();
    cy.get('.p-dialog').should('not.exist');

    expectMonthSpent(6, '60,00 €');
    expectMonthSpent(7, '0,00 €');
    expectMonthSpent(8, '0,00 €');
    expectMonthSpent(12, '0,00 €');
  });

  it('should keep a payment changed on its own when the series ends', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    cy.visit('/month?year=2026&month=12');
    openHistoryAction('Luz', 'pencil');
    cy.contains('.expense-sheet', 'diciembre de 2026').should('be.visible');
    cy.get('#expense-also-following').should('not.be.checked');
    cy.get('#expense-amount').clear().type('85');
    submitAddExpense();

    cy.visit('/month?year=2026&month=7');
    openHistoryAction('Luz', 'trash');
    cy.get('#delete-also-following').check({ force: true });
    cy.get('#confirm-expense-delete').should('have.text', 'Eliminar').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');

    expectMonthSpent(6, '60,00 €');
    expectMonthSpent(11, '0,00 €');
    expectMonthSpent(12, '85,00 €');
    cy.visit('/month?year=2027&month=1');
    cy.get('.budget-hero-income').should('contain.text', '1.000,00');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
  });

  it('should change later payments of a recurring expense more than once and end it from any payment', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-amount').clear().type('75');
    submitAddExpense();
    cy.url().should('include', '/year');
    goToMonth();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '60,00 €');
    cy.get('.month-selector .p-button').last().click({ force: true });
    cy.get('.budget-summary .triad-ring-value').should('have.text', '75,00 €');

    cy.visit('/month?year=2026&month=9');
    openHistoryAction('Luz', 'pencil');
    cy.get('#expense-amount').clear().type('90');
    cy.get('#expense-also-following').check({ force: true });
    submitAddExpense();

    expectMonthSpent(6, '60,00 €');
    expectMonthSpent(8, '75,00 €');
    expectMonthSpent(9, '90,00 €');
    expectMonthSpent(10, '90,00 €');

    cy.visit('/month?year=2026&month=6');
    openHistoryAction('Luz', 'trash');
    cy.get('#delete-also-following').check({ force: true });
    cy.get('#confirm-expense-delete').should('have.text', 'Eliminar').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');
    expectMonthSpent(6, '0,00 €');
    expectMonthSpent(9, '0,00 €');
  });

  it('should reset the following-payments choice every time the form opens', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openHistoryAction('Luz', 'pencil');
    cy.get('#expense-also-following').check({ force: true });
    cy.contains('.expense-sheet button', 'Cancelar').click();
    cy.get('.expense-sheet').should('not.exist');

    cy.contains('[data-testid="expense"]', 'Luz').find('.pi-pencil').closest('button').click();
    cy.get('#expense-also-following').should('not.be.checked');
    cy.contains('.expense-sheet button', 'Cancelar').click();
    cy.contains('[data-testid="expense"]', 'Luz').find('.pi-trash').closest('button').click();
    cy.get('#delete-also-following').check({ force: true });
    cy.contains('.p-dialog button', 'Cancelar').click();
    cy.contains('[data-testid="expense"]', 'Luz').find('.pi-trash').closest('button').click();
    cy.get('#delete-also-following').should('not.be.checked');
  });

  it('should keep the page behind locked when moving between recurring dialogs', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');
    cy.get('body').should('have.css', 'overflow-y', 'visible');

    for (const action of [
      '[data-testid="edit-recurring-expense"]',
      '[data-testid="end-recurring-expense"]',
    ]) {
      openRecurringExpenses();
      cy.get(action).click();
      cy.url().should('include', '/year');
      cy.get('.p-dialog').should('have.length', 1);
      cy.get('body').should('have.css', 'overflow-y', 'hidden');
      cy.contains('.p-dialog button', 'Cancelar').click();
      cy.get('.p-dialog').should('not.exist');
      cy.get('body').should('have.css', 'overflow-y', 'visible');
    }
  });

  it('should close only the month picker with Escape', () => {
    createBudget('1000');
    goToMonth();

    for (const target of ['#monthly-income-month', '.p-datepicker-month', '.p-datepicker-prev-button']) {
      openEditMonthlyIncome();
      cy.get('#monthly-income-edit-input').clear().type('1234');
      cy.get('#monthly-income-month').click();
      cy.get('.p-datepicker-panel')
        .should('be.visible')
        .and('not.have.class', 'p-anchored-overlay-enter-active');
      cy.get(target).first().focus();
      cy.get(target).first().trigger('keydown', { key: 'Escape', code: 'Escape' });
      cy.get('.p-datepicker-panel').should('not.exist');
      cy.get('.transaction-sheet').should('not.have.class', 'p-dialog-leave-active');
      cy.get('#monthly-income-edit-input').should('have.value', '1234');

      cy.get('#monthly-income-edit-input').trigger('keydown', { key: 'Escape', code: 'Escape' });
      cy.get('.transaction-sheet').should('not.exist');
    }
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
    cy.get('#expense-repeat').type('1');
    cy.get('#expense-submit').should('contain.text', 'Guardar gasto');

    cy.get('#expense-amount').clear();
    cy.get('#expense-amount').type('90');
    cy.get('#expense-description').type('Alquiler');
    cy.get('#expense-date').should('have.value', '2026-05-01');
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

    openEditMonthlyIncome();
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

    openEditMonthlyIncome();
    cy.get('#monthly-income-month').should('have.value', 'Julio 2026');
    cy.contains('.transaction-sheet', 'al mes completo').should('be.visible');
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

    cy.contains('h1', 'Presupuesto anual').should('be.visible');
    cy.contains('.budget-hero-label', 'Ingresos anuales').should('be.visible');
    cy.contains('12.000,00 €').should('be.visible');

    cy.get('[data-testid^="year-month-card-"]').should('have.length', 12);
    cy.get('[data-testid="annual-group-needs"]').should('contain', '6.000,00 €');
    cy.get('[data-testid="annual-group-wants"]').should('contain', '3.600,00 €');
    cy.get('[data-testid="annual-group-savings"]').should('contain', '2.400,00 €');

    cy.get(`[data-testid="year-month-card-${currentMonth}"]`).click();
    cy.url().should('include', '/month');
    cy.contains('.budget-hero-label', 'Ingresos mensuales').should('be.visible');
    cy.contains('1.000,00 €').should('be.visible');

    navTo('Año');
    cy.url().should('include', '/year');
    cy.contains('h1', 'Presupuesto anual').should('be.visible');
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
    cy.contains('.budget-hero-label', 'Ingresos mensuales').should('be.visible');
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

  it('shows the app version at the foot of settings', () => {
    createBudget('1000');
    navTo('Ajustes');

    cy.readFile('package.json').then(({ version }: { version: string }) => {
      cy.get('.settings-about')
        .should('have.length', 1)
        .and('have.text', `TRIADA ${version} · tus datos se guardan solo en este dispositivo`);
      cy.get('#settings-language').select('English');
      cy.get('.settings-about').should('have.text', `TRIADA ${version} · your data stays on this device only`);
    });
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

    cy.contains('Aún no has guardado ninguna copia').should('be.visible');
    cy.get('#settings-export').click();

    cy.then(() => {
      expect(createObjectUrlCallCount).to.eq(1);
      expect(downloadClickCallCount).to.eq(1);
    });
    cy.contains('Copia guardada').should('be.visible');
    cy.contains('Última copia: hoy').should('be.visible');

    const snapshot = buildImportSnapshot();

    cy.get('input[type="file"]').selectFile(
      {
        contents: Cypress.Buffer.from(JSON.stringify(snapshot)),
        fileName: 'triada-import.json',
        mimeType: 'application/json',
      },
      { force: true },
    );

    cy.contains('.p-dialog:visible', 'Se sustituirán todos tus datos').should('be.visible');
    cy.get('#settings-import-confirm').click();

    cy.contains('Copia restaurada').should('be.visible');
    cy.url().should('include', '/year');
    cy.contains('900,00 €').should('be.visible');
    cy.contains('1.000,00 €').should('not.exist');
  });

  it('should erase all data from settings and start over from setup', () => {
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-10');
    navTo('Ajustes');

    cy.get('#settings-clear').click();
    cy.contains('.p-dialog:visible', 'No se puede deshacer').contains('button', 'Cancelar').click();
    cy.get('.p-dialog').should('not.exist');
    cy.url().should('include', '/settings');

    cy.window().then((win) => {
      cy.stub(win.HTMLAnchorElement.prototype, 'click').as('download');
    });
    cy.get('#settings-clear').click();
    cy.get('#settings-clear-backup').click();
    cy.get('@download').should('have.been.calledOnce');
    cy.contains('Copia guardada').should('be.visible');
    cy.get('#settings-clear-confirm').click();
    cy.url().should('include', '/setup');
    cy.contains('Datos eliminados').should('be.visible');
    cy.visit('/month');
    cy.url().should('include', '/setup');

    createBudget('2000');
    cy.contains('24.000,00 €').should('be.visible');
    goToMonth();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
  });

  it('should keep navigating when the database stops responding', () => {
    createBudget('1000');
    cy.get('.budget-summary').should('be.visible');
    cy.window().then((win) => {
      cy.stub(win.IDBDatabase.prototype, 'transaction').throws(new Error('connection lost'));
    });

    navTo('Mes');
    cy.url().should('include', '/month');
    navTo('Año');
    cy.url().should('include', '/year');
    cy.contains('No se pudo cargar').should('be.visible');
  });

  it('should keep the scroll clear of the status bar and the navigation', () => {
    cy.viewport(390, 844);
    createBudget('1000');
    cy.document().then((doc) => {
      doc.documentElement.style.setProperty('--t-safe-top', '59px');
      doc.documentElement.style.setProperty('--t-safe-bottom', '34px');
    });

    const expectEndAboveNav = (selector: string) => {
      cy.get(selector).should('exist');
      cy.scrollTo('bottom', { ensureScrollable: false });
      cy.get('.bottom-nav').then(($nav) => {
        cy.get(selector).should(($end) => {
          const gap = $nav[0]!.getBoundingClientRect().top - $end[0]!.getBoundingClientRect().bottom;
          expect(gap, 'space above the navigation').to.be.closeTo(24, 1);
        });
      });
      cy.window().then((win) => {
        const top = win.document.elementFromPoint(195, 30);
        expect(top?.className).to.equal('status-bar-backdrop');
      });
    };

    cy.get('.p-toast-message').should(($toast) => {
      const rect = $toast[0]!.getBoundingClientRect();
      expect(rect.left, 'toast left edge').to.be.at.least(0);
      expect(rect.top, 'toast below the status bar').to.be.at.least(59);
    });
    expectEndAboveNav('[data-testid="year-month-card-12"]');
    cy.window().its('scrollY').should('be.greaterThan', 0);
    navTo('Ajustes');
    cy.contains('h1', 'Configuración').should('be.visible');
    cy.window().its('scrollY').should('equal', 0);
    expectEndAboveNav('.settings-about');
    goToMonth();
    expectEndAboveNav('.group-display[data-group="savings"]');
    navTo('Ajustes');
    cy.get('.page-container').should('have.css', 'overflow-y', 'visible');

    navTo('Año');
    cy.get('[data-testid="year-month-card-1"]').should('have.css', 'color', 'rgb(20, 20, 15)');
  });
});
