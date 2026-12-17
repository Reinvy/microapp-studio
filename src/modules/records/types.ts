export interface PublicRecordRow {
  id: string;
  data: Readonly<Record<string, unknown>>;
  createdAt?: string;
}

export type RecordsByCollection = Record<string, PublicRecordRow[]>;
