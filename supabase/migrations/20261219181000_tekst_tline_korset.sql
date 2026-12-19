-- Teksten for T-line-up og Korset, i samsvar med oppstillingen Roger godkjente 19.12.2026.
update public.exercises set description =
  'Fargene på merket. 10 røde på linja mellom blå og svart, 5 på hver side av rosa, og 5 røde på tvers av bordet gjennom rosa. Bom avslutter forsøket.'
  where sharing = 'bank' and bank_number = 11;
update public.exercises set description =
  'Fargene på merket. 15 røde i et kors rundt blå: 7 på linja mellom blå og svart, og 8 på tvers av bordet gjennom blå, 4 på hver side. Bom avslutter forsøket.'
  where sharing = 'bank' and bank_number = 12;
