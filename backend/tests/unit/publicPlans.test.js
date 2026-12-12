import { expect } from 'chai';
import { formatPublicPlan } from '../../src/modules/plans/planController.js';

describe('Public Plans Formatting', () => {
  it('formata monthlyPrice string e currency AOA para os campos esperados pelo Portal SaaS', () => {
    const rawPlan = {
      id: '39f1bd85-7b94-4f16-a59b-87f9136af6a3',
      name: 'starter',
      displayName: 'Starter',
      description: 'Ideal para pequenas equipas',
      monthlyPrice: '25000.00',
      yearlyPrice: '300000.00',
      currency: 'AOA',
      maxUsers: 7,
      maxClients: 50,
      maxStorageGB: 5,
      maxTicketsPerMonth: -1,
      featuresText: [],
      trialDays: 20,
      isDefault: false
    };

    const formatted = formatPublicPlan(rawPlan, 0);

    expect(formatted.name).to.equal('Starter');
    expect(formatted.planId).to.equal('starter');
    expect(formatted.priceValue).to.equal(25000);
    expect(formatted.currencySymbol).to.equal('Kz');
    expect(formatted.price).to.equal('Kz25000');
    expect(formatted.highlighted).to.equal(false);
    expect(formatted.features).to.include('Até 7 utilizadores');
    expect(formatted.features).to.include('Até 50 clientes B2B');
    expect(formatted.features).to.include('5 GB de armazenamento');
    expect(formatted.features).to.include('Tickets ilimitados/mês');
  });

  it('usa featuresText customizadas quando preenchidas e marca plano padrão como highlighted', () => {
    const rawPlan = {
      id: '9d05d66c-8d20-4a86-ba00-72d7d4ab729e',
      name: 'professional',
      displayName: 'Professional',
      monthlyPrice: '75000.00',
      currency: 'AOA',
      maxUsers: 15,
      maxClients: 100,
      maxStorageGB: 50,
      maxTicketsPerMonth: -1,
      featuresText: ['Feature A', 'Feature B'],
      trialDays: 20,
      isDefault: true
    };

    const formatted = formatPublicPlan(rawPlan, 1);

    expect(formatted.highlighted).to.equal(true);
    expect(formatted.features).to.deep.equal(['Feature A', 'Feature B']);
  });

  it('trata planos gratuitos (0) e sob consulta (-1) corretamente', () => {
    const freePlan = formatPublicPlan({ name: 'free', displayName: 'Grátis', monthlyPrice: '0.00', currency: 'EUR', maxUsers: 3, maxClients: 5, maxStorageGB: 1, maxTicketsPerMonth: 100 }, 0);
    const customPlan = formatPublicPlan({ name: 'custom', displayName: 'Custom', monthlyPrice: '-1', currency: 'AOA', maxUsers: -1, maxClients: -1, maxStorageGB: -1, maxTicketsPerMonth: -1 }, 2);

    expect(freePlan.price).to.equal('Grátis');
    expect(freePlan.priceValue).to.equal(0);
    expect(customPlan.price).to.equal('Contacte-nos');
    expect(customPlan.features).to.include('Utilizadores ilimitados');
  });
});
