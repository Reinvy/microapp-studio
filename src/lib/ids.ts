import { v7 as uuidv7 } from 'uuid';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newUuidV7(): string {
  return uuidv7();
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
