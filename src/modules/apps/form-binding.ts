import { copy } from '@/lib/copy';
import {
  isFormFieldNodeType,
  type CanvasNode,
  type FormFieldNodeType,
} from './node-schema';
import type { Field, FieldType } from './document';

export type FormFieldCanvasNode = Extract<CanvasNode, { type: FormFieldNodeType }>;
export type FormContainerNode = Extract<CanvasNode, { type: 'form' }>;

export const FIELD_NODE_TO_FIELD_TYPE: Record<FormFieldNodeType, FieldType> = {
  fieldText: 'text',
  fieldEmail: 'email',
  fieldNumber: 'number',
  fieldTextarea: 'longText',
  fieldSelect: 'select',
  fieldRadio: 'select',
  fieldCheckbox: 'checkbox',
  fieldDate: 'date',
};

export const FIELD_TYPE_TO_FIELD_NODE: Record<FieldType, FormFieldNodeType> = {
  text: 'fieldText',
  email: 'fieldEmail',
  number: 'fieldNumber',
  longText: 'fieldTextarea',
  select: 'fieldSelect',
  date: 'fieldDate',
  checkbox: 'fieldCheckbox',
};

export function isFormFieldNode(node: CanvasNode): node is FormFieldCanvasNode {
  return isFormFieldNodeType(node.type);
}

export interface BoundFormEntry {
  node: FormFieldCanvasNode;
  field?: Field;
  effectiveField?: Field;
  mismatch: boolean;
  missing: boolean;
}

export interface ResolvedFormFields {
  entries: BoundFormEntry[];
  effectiveFields: Field[];
  errors: Array<{ code: string; message: string; nodeId?: string }>;
}

export function collectFormFieldNodes(formNode: FormContainerNode): FormFieldCanvasNode[] {
  const result: FormFieldCanvasNode[] = [];
  const visit = (children: readonly CanvasNode[]): void => {
    for (const child of children) {
      if (child.type === 'form') continue; // nested forms are invalid and never flatten
      if (isFormFieldNode(child)) result.push(child);
      if (child.children.length > 0) visit(child.children);
    }
  };
  visit(formNode.children);
  return result;
}

export function resolveFormFields(
  formNode: FormContainerNode,
  collections: ReadonlyArray<{ key: string; fields: Field[] }>,
): ResolvedFormFields {
  const collection = collections.find((item) => item.key === formNode.props.collectionKey);
  const nodes = collectFormFieldNodes(formNode);
  const entries: BoundFormEntry[] = [];
  const effectiveFields: Field[] = [];
  const errors: ResolvedFormFields['errors'] = [];
  const seenKeys = new Set<string>();

  for (const node of nodes) {
    const fieldKey = node.props.fieldKey;
    if (node.hidden) continue;
    const field = collection?.fields.find((candidate) => candidate.key === fieldKey);
    const expectedType = FIELD_NODE_TO_FIELD_TYPE[node.type];
    const mismatch = Boolean(field && field.type !== expectedType);
    const missing = !fieldKey || !field;

    if (seenKeys.has(fieldKey) && fieldKey) {
      errors.push({
        code: 'duplicate_field_binding',
        message: copy.render.validation.duplicateFieldBinding,
        nodeId: node.id,
      });
    } else if (fieldKey) {
      seenKeys.add(fieldKey);
    }

    if (missing) {
      errors.push({
        code: fieldKey ? 'missing_bound_field' : 'missing_field_binding',
        message: fieldKey
          ? copy.render.validation.missingBoundField
          : copy.render.validation.missingFieldBinding,
        nodeId: node.id,
      });
    } else if (mismatch) {
      errors.push({
        code: 'field_type_mismatch',
        message: copy.render.validation.fieldTypeMismatch,
        nodeId: node.id,
      });
    }

    let effectiveField: Field | undefined;
    if (field && !mismatch) {
      const requiredMode = node.props.requiredMode ?? 'inherit';
      const required =
        requiredMode === 'required'
          ? true
          : requiredMode === 'optional'
            ? false
            : field.required;
      const placeholder = node.props.placeholder?.trim() || field.placeholder || undefined;
      effectiveField = {
        ...field,
        label: node.props.labelOverride?.trim() || field.label,
        required,
        ...(placeholder !== undefined ? { placeholder } : {}),
      };
      effectiveFields.push(effectiveField);
    }

    entries.push({
      node,
      ...(field !== undefined ? { field } : {}),
      ...(effectiveField !== undefined ? { effectiveField } : {}),
      mismatch,
      missing,
    });
  }

  return { entries, effectiveFields, errors };
}

export function findAncestorForm(
  pageNodes: readonly CanvasNode[],
  targetNodeId: string,
): FormContainerNode | undefined {
  const walk = (
    list: readonly CanvasNode[],
    currentForm?: FormContainerNode,
  ): FormContainerNode | undefined => {
    for (const node of list) {
      if (node.id === targetNodeId) return currentForm;
      const nextForm = node.type === 'form' ? (node as FormContainerNode) : currentForm;
      if (node.children.length > 0) {
        const found = walk(node.children, nextForm);
        if (found) return found;
      }
    }
    return undefined;
  };
  return walk(pageNodes);
}

export function hasAncestorFormType(pageNodes: readonly CanvasNode[], targetNodeId: string): boolean {
  return Boolean(findAncestorForm(pageNodes, targetNodeId));
}
