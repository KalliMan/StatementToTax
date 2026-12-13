export type ManualKind = 'lot' | 'sale' | 'dividend';
export type ManualInstrumentKind = 'share' | 'etf' | 'fund';

export interface ManualEntryBase {
  id: string; // crypto.randomUUID()
  kind: ManualKind;
  label: string; // trimmed, upper-cased when used as symbol
  name?: string;
  isin?: string;
  country: string; // ISO alpha-2
  instrumentKind: ManualInstrumentKind;
  date: string; // YYYY-MM-DD
  currency: string;
}

export interface ManualLot extends ManualEntryBase {
  kind: 'lot';
  quantity: string;
  totalCost: string;
}

export interface ManualSale extends ManualEntryBase {
  kind: 'sale';
  quantity: string;
  proceeds: string;
}

export interface ManualDividend extends ManualEntryBase {
  kind: 'dividend';
  gross: string;
  taxWithheld: string;
}

export type ManualEntry = ManualLot | ManualSale | ManualDividend;
