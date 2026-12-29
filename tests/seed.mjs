// A made-up month of data, shared by the app tests and the README screenshots.
const R = (n) => n * 100;

export const seeded = () => {
  let n = 0;
  const tx = (kind, date, amount, delta, o = {}) => ({ id: 't' + ++n, kind, date, at: n, amount, delta, ...o });
  const ex = (d, amt, pot, cat, note) => tx('expense', `2026-12-${d}`, R(amt), { [pot]: -R(amt) }, { cat, note });
  return {
    v: 1, ready: true,
    settings: { income: R(50000), payday: 1, split: { needs: 50, wants: 20, savings: 20, emergency: 10 }, emergencyMonths: 6, remindDaily: false, remindSalary: false, remindHour: 21, haptics: true, name: 'Aaron' },
    cycles: [{ id: 'c1', start: '2026-12-01', end: '2027-01-01', salary: R(50000) }],
    goals: [{ id: 'g1', name: 'Goa trip', target: R(30000), by: '2027-05-01' }, { id: 'g2', name: 'New phone', target: R(18000), by: '2027-03-01' }, { id: 'g3', name: 'Headphones', target: R(4000), by: '2027-02-01' }],
    bills: [{ id: 'b1', name: 'Rent', amount: R(9000), day: 3, paidIn: ['c1'] }, { id: 'b2', name: 'Electricity', amount: R(1400), day: 23, paidIn: [] }],
    loans: [{ id: 'l1', person: 'Ravi', amount: R(3000), date: '2026-12-05', due: '2026-12-15', from: 'wants' }, { id: 'l2', person: 'Meera', amount: R(1200), date: '2026-12-12', from: 'savings' }],
    txs: [
      tx('opening', '2026-12-01', R(36000), { savings: R(4000), emergency: R(32000) }, { note: 'Already saved' }),
      tx('salary', '2026-12-01', R(50000), { needs: R(25000), wants: R(10000), savings: R(10000), emergency: R(5000) }, { carried: 0 }),
      tx('move', '2026-12-01', R(6000), { savings: -R(6000), 'goal:g1': R(6000) }, { note: 'Payday top-up' }),
      tx('move', '2026-12-01', R(4000), { savings: -R(4000), 'goal:g3': R(4000) }),
      tx('expense', '2026-12-03', R(9000), { needs: -R(9000) }, { cat: 'bills', note: 'Rent', billId: 'b1' }),
      ex('02', 640, 'needs', 'groceries', 'Weekly shop'), ex('04', 220, 'needs', 'travel'), ex('05', 480, 'wants', 'eatingout', 'Dosa with Asha'),
      tx('lend', '2026-12-05', R(3000), { wants: -R(3000), 'lent:l1': R(3000) }, { loanId: 'l1', note: 'Ravi' }),
      ex('06', 350, 'needs', 'food'), ex('07', 900, 'wants', 'shopping', 'T-shirt'), ex('09', 310, 'needs', 'travel'), ex('10', 760, 'needs', 'groceries'),
      tx('lend', '2026-12-12', R(1200), { savings: -R(1200), 'lent:l2': R(1200) }, { loanId: 'l2', note: 'Meera' }),
      ex('12', 1500, 'wants', 'fun', 'Concert'), ex('13', 180, 'needs', 'food'), ex('15', 430, 'needs', 'health', 'Pharmacy'), ex('16', 260, 'needs', 'food'), ex('18', 540, 'needs', 'groceries'), ex('19', 390, 'wants', 'eatingout'), ex('20', 210, 'needs', 'travel'),
      ex('21', 180, 'needs', 'food', 'Lunch'),
    ],
  };
};
