export interface PublicRecordRow {
  id: string;
  data: Readonly<Record<string, unknown>>;
  createdAt?: string;
}

export type RecordsByCollection = Record<string, PublicRecordRow[]>;

export interface RecordListItem {
  id: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
