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

function pickRecurringAction(label: string): void {
  cy.get('#manage-recurring').click();
  cy.contains('#monthly-movements-sheet button', label).click();
  cy.get('#monthly-movements-sheet').should('not.exist');
}

function openRecurringExpenses(): void {
  pickRecurringAction('Ver gastos recurrentes');
}

function openAddRecurringExpense(): void {
  openRecurringExpenses();
  cy.get('#add-recurring-expense').click();
  cy.get('.expense-sheet').should('be.visible');
}

function openEditMonthlyIncome(): void {
  pickRecurringAction('Editar nómina');
  cy.get('#monthly-income-edit-input-sheet-title').should('have.text', 'Editar nómina');
}

function pickMonth(fieldId: string, label: string): void {
  cy.get(`#${fieldId}`).click();
  cy.contains('.p-datepicker-month', label).click();
  cy.get('.p-datepicker-panel').should('not.exist');
}

function addRecurringExpense(amount: string, description: string, date: string): void {
  openAddRecurringExpense();
  cy.get('#expense-amount').clear().type(amount);
  cy.get('#expense-description').type(description);
  cy.get('#expense-date').type(date);
  submitAddExpense();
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
    cy.get('[data-testid="one-off-income-list"]').should('contain.text', 'Venta del PC');
    cy.reload();
    cy.get('[data-testid="one-off-income-list"]').should('contain.text', 'Venta del PC');
    navTo('Año');
    cy.get('[data-testid="year-month-card-6"] .month-card-income').should('contain.text', '2.250,00');
    cy.get('[data-testid="year-month-card-6"]').click();
    cy.get('[data-testid="edit-one-off-income"]').click();
    cy.contains('.transaction-sheet h2', 'Editar ingreso puntual').should('be.visible');
    cy.get('#one-off-date').type('2026-07-01').should('have.value', '2026-07-01');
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

  it('opens monthly management as a dismissible bottom sheet', () => {
    cy.viewport(320, 568);
    createBudget('1800');
    goToMonth();

    cy.contains('#manage-recurring', 'Cada mes').should(($action) => {
      const action = $action[0]!;
      const doc = action.ownerDocument;
      const style = doc.defaultView!.getComputedStyle(action);
      const addStyle = doc.defaultView!.getComputedStyle(doc.querySelector('#bottom-nav-add')!);
      expect(style.backgroundColor).to.equal(addStyle.backgroundColor);
      expect(style.boxShadow).not.to.equal('none');
    }).click();
    expectEdgeToEdgeSheet('#monthly-movements-sheet');
    cy.contains('#monthly-movements-sheet h2', 'Movimientos mensuales').should('be.visible');
    cy.contains('#monthly-movements-sheet button', 'Editar nómina').should('contain.text', '1.800,00 €');
    cy.contains('#monthly-movements-sheet button', 'Ver gastos recurrentes').should('be.visible');
    cy.get('#monthly-movements-sheet button[aria-label="Cerrar"]').click();
    cy.get('#monthly-movements-sheet').should('not.exist');
  });

  it('should create a budget in setup and land on the year view', () => {
    cy.contains('Crea tu presupuesto en menos de 60 segundos').should('be.visible');
    createBudget('1000');

    cy.get('.p-toast')
      .should('contain.text', 'Presupuesto creado')
      .and('not.contain.text', String(new Date().getFullYear()));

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

    cy.contains('Ingreso Mensual').should('be.visible');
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
    cy.contains('.expense-history-item', 'Gasto fuera del año').should('be.visible');
    cy.contains('.expense-history-date', '20 feb 2027').should('be.visible');
    cy.visit('/month?year=2028&month=3');
    cy.contains('[data-testid="one-off-income-list"] li', 'Ingreso fuera del año').should('be.visible');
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
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('.expense-history-date', '28 feb 2027').should('be.visible');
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
    cy.contains('.expense-history-item', 'Supermercado semanal')
      .find('.expense-history-category')
      .should('have.text', 'Alimentación');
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
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1000');

    goToMonth();
    openAddRecurringExpense();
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
    cy.contains('.expense-history-item', 'Renta fija')
      .find('.expense-history-recurring')
      .should('have.text', 'Recurrente');
    cy.contains('.p-dialog:visible button', 'Cerrar').click();

    openRecurringExpenses();
    cy.get('[data-testid="recurring-expense"]').should(($row) => {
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
    cy.get('#expense-scope-month').should('have.value', 'Julio 2026');
    cy.get('#expense-amount').clear().type('75');
    submitAddExpense();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '75,00 €');

    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    pickMonth('recurring-end-month', 'Ago');
    cy.get('#confirm-expense-delete').click();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '75,00 €');
    cy.get('.month-selector .p-button').last().click();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
    expectMonthSpent(6, '50,00 €');
  });

  it('should end a recurring expense from a whole month and say so', () => {
    freezeMidJune();
    createBudget('1000');
    cy.visit('/month?year=2026&month=5');
    addRecurringExpense('50', 'Alquiler', '2026-05-01');

    cy.visit('/month?year=2026&month=6');
    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#recurring-end-month').should('have.value', 'Junio 2026');
    cy.get('#recurring-end-only-month').should('not.be.checked');
    cy.contains('.p-dialog:visible', 'Se aplica al mes completo y a los siguientes').should('be.visible');
    cy.get('#confirm-expense-delete').should('contain.text', 'Dar de baja').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');

    expectMonthSpent(5, '50,00 €');
    expectMonthSpent(6, '0,00 €');
    expectMonthSpent(7, '0,00 €');
  });

  it('should change or remove a recurring expense in a single month', () => {
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-amount').clear().type('85');
    cy.get('#expense-scope-only-month').check({ force: true });
    cy.contains('.expense-sheet', 'Se aplica solo a ese mes').should('be.visible');
    pickMonth('expense-scope-month', 'Jul');
    cy.get('#expense-scope-only-month').should('be.checked');
    submitAddExpense();

    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#recurring-end-only-month').should('not.be.checked').check({ force: true });
    pickMonth('recurring-end-month', 'Sep');
    cy.get('#confirm-expense-delete').should('contain.text', 'Eliminar gasto').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');

    expectMonthSpent(6, '60,00 €');
    expectMonthSpent(7, '85,00 €');
    expectMonthSpent(8, '60,00 €');
    expectMonthSpent(9, '0,00 €');
    expectMonthSpent(10, '60,00 €');
  });

  it('repeats an expense every year and manages it from its next payment', () => {
    cy.viewport(320, 568);
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    cy.get('.budget-summary').should('be.visible');
    cy.get('#manage-periodic').should('not.exist');

    openAddExpense();
    cy.get('#expense-amount').clear().type('600');
    cy.get('#expense-description').type('Seguro');
    cy.get('#expense-date').type('2026-03-10');
    cy.get('#expense-repeat').should('have.attr', 'placeholder', 'No se repite').type('2.5');
    cy.get('#expense-submit').should('be.disabled');
    cy.contains('.expense-sheet', 'Indica un número entero de meses').should('be.visible');
    cy.get('#expense-repeat').clear().type('0');
    cy.get('#expense-submit').should('be.enabled');
    cy.get('#expense-repeat').clear().type('12');
    cy.get('#expense-submit').should('be.enabled');
    expectEdgeToEdgeTransactionSheet();
    submitAddExpense();

    cy.get('#manage-periodic').click();
    cy.contains('[data-testid="periodic-expense"]', 'Próximo pago: 10 mar 2027').should('be.visible');
    cy.get('[data-testid="edit-periodic-expense"]').click();
    cy.contains('.expense-sheet', 'marzo de 2027').should('be.visible');
    cy.contains('.expense-sheet', 'Solo el pago del 10 mar 2027').should('be.visible');
    cy.get('#expense-only-payment').should('not.be.checked');
    cy.get('#expense-amount').clear().type('650');
    submitAddExpense();

    cy.get('#manage-periodic').click();
    cy.contains('[data-testid="periodic-expense"]', '650,00 €').should('be.visible');
    cy.get('[data-testid="end-periodic-expense"]').click();
    cy.get('#periodic-end-only-payment').should('not.be.checked');
    cy.get('#confirm-expense-delete').should('contain.text', 'Dar de baja').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');
    cy.get('#manage-periodic').should('not.exist');

    cy.visit('/month?year=2027&month=3');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
    expectMonthSpent(4, '0,00 €');
    expectMonthSpent(3, '600,00 €');
    openRecurringExpenses();
    cy.contains('.p-dialog:visible', 'No hay gastos recurrentes').should('be.visible');
    cy.contains('.p-dialog:visible', 'Gastos recurrentes').find('.p-dialog-close-button').click();
    cy.get('.group-display[data-group="needs"]').click();
    cy.contains('.expense-history-recurring', 'Cada año').should('be.visible');
  });

  it('shows the replacement category in the periodic list after deleting the original', () => {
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

    cy.get('#manage-periodic').click();
    cy.get('[data-testid="periodic-expense"]')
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

  it('should end a recurring expense from a month it no longer has', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#recurring-end-only-month').check({ force: true });
    pickMonth('recurring-end-month', 'Sep');
    cy.get('#confirm-expense-delete').click();
    cy.get('.p-dialog').should('not.exist');

    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    pickMonth('recurring-end-month', 'Sep');
    cy.get('#confirm-expense-delete').click();
    cy.get('.p-dialog').should('not.exist');

    expectMonthSpent(8, '60,00 €');
    expectMonthSpent(9, '0,00 €');
    expectMonthSpent(10, '0,00 €');
    expectMonthSpent(12, '0,00 €');
  });

  it('should end a recurring expense from a month changed on its own', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-amount').clear().type('85');
    cy.get('#expense-scope-only-month').check({ force: true });
    pickMonth('expense-scope-month', 'Dic');
    submitAddExpense();

    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    pickMonth('recurring-end-month', 'Dic');
    cy.get('#confirm-expense-delete').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');
    cy.get('.p-dialog').should('not.exist');

    expectMonthSpent(11, '60,00 €');
    expectMonthSpent(12, '85,00 €');
    cy.visit('/month?year=2027&month=1');
    cy.get('.budget-hero-income').should('contain.text', '1.000,00');
    cy.get('.budget-summary .triad-ring-value').should('have.text', '0,00 €');
  });

  it('should reach later months of a recurring expense after its amount changed', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-amount').clear().type('75');
    pickMonth('expense-scope-month', 'Jul');
    submitAddExpense();
    cy.get('.budget-summary .triad-ring-value').should('have.text', '60,00 €');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-amount').clear().type('90');
    pickMonth('expense-scope-month', 'Sep');
    submitAddExpense();
    cy.contains('.p-toast', 'no existe en el mes elegido').should('not.exist');

    expectMonthSpent(6, '60,00 €');
    expectMonthSpent(8, '75,00 €');
    expectMonthSpent(9, '90,00 €');

    cy.visit('/month?year=2026&month=6');
    openRecurringExpenses();
    cy.get('[data-testid="end-recurring-expense"]').click();
    cy.get('#confirm-expense-delete').click();
    cy.contains('.p-toast', 'Gasto eliminado').should('be.visible');
    expectMonthSpent(6, '0,00 €');
    expectMonthSpent(9, '0,00 €');
  });

  it('should reset the single-month choice every time the form opens', () => {
    freezeMidJune();
    createBudget('1000');
    goToMonth();
    addRecurringExpense('60', 'Luz', '2026-06-01');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-scope-only-month').check({ force: true });
    cy.contains('.expense-sheet button', 'Cancelar').click();
    cy.get('.expense-sheet').should('not.exist');

    openRecurringExpenses();
    cy.get('[data-testid="edit-recurring-expense"]').click();
    cy.get('#expense-scope-only-month').should('not.be.checked');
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
      '#add-recurring-expense',
    ]) {
      openRecurringExpenses();
      cy.get(action).click();
      cy.contains('.p-dialog h2, .p-dialog-title', 'Gastos recurrentes').should('not.exist');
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

    openAddRecurringExpense();
    expectEdgeToEdgeTransactionSheet();
    cy.contains('.transaction-sheet h2', 'Nuevo gasto recurrente').should('be.visible');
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
    cy.contains('Datos borrados').should('be.visible');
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
