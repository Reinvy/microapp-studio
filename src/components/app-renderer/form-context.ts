import { createContext, useContext } from 'react';
import type { Field } from '@/modules/apps/document';
import type { RendererMode } from './types';

export interface FormFieldsContextValue {
  mode: RendererMode;
  pageId: string;
  errors: Readonly<Record<string, string>>;
  onFieldChange: (field: Field, value: unknown) => void;
  onFieldBlur: (field: Field, value: unknown) => void;
}

export const FormFieldsContext = createContext<FormFieldsContextValue | null>(null);

export function useFormFieldsContext(): FormFieldsContextValue | null {
  return useContext(FormFieldsContext);
}
