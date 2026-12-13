export const bg = {
  app: {
    name: 'StatementToTax',
    taxYearLabel: 'Данъчна година {year} · България',
    privacyBadge: 'Файловете не напускат устройството ви',
    languageSwitchLabel: 'Език',
  },
  home: {
    title: 'От брокерското извлечение до годишната данъчна декларация',
    lead: 'Качете файловете от брокера си и вижте точно какво да попълните в Приложение 5 и Приложение 8 на портала на НАП, поле по поле.',
    comingSoon: 'В процес на разработка. Първата версия ще поддържа Revolut и E*Trade.',
    disclaimer: 'Инструментът не е данъчна консултация. Вие отговаряте за подадената декларация.',
  },
};

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof bg>;
