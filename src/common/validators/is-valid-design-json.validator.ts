import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * TipTap node types that @maily-to/core produces.
 * Any node type outside this set is rejected to prevent unexpected markup injection.
 */
const ALLOWED_TIPTAP_NODE_TYPES = new Set([
  // Core TipTap nodes
  'doc',
  'paragraph',
  'heading',
  'text',
  'hardBreak',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'image',
  'link',
  'variable',
  // Maily email-builder nodes
  'button',
  'spacer',
  'divider',
  'columns',
  'column',
  'section',
  'logo',
  'inlineImage',
  'linkCard',
  'footer',
  'repeat',
  'htmlCodeBlock',
  'imageUpload',
]);

/**
 * TipTap mark types that @maily-to/core produces.
 * Marks are inline text decorations (bold, italic, etc.) and carry no structural
 * injection risk — only the node whitelist needs to block dangerous elements like
 * <script> or <iframe>. Validated separately so rich-text templates are not rejected.
 */
const ALLOWED_TIPTAP_MARK_TYPES = new Set([
  'bold',
  'italic',
  'underline',
  'strike',
  'link',
  'code',
  'textStyle',
  'highlight',
]);

type TipTapNode = {
  type?: string;
  content?: TipTapNode[];
  marks?: TipTapNode[];
  [key: string]: unknown;
};

function findDisallowedNodeType(node: TipTapNode): string | null {
  if (node.type !== undefined && !ALLOWED_TIPTAP_NODE_TYPES.has(node.type)) {
    return node.type;
  }

  for (const child of node.content ?? []) {
    const disallowed = findDisallowedNodeType(child);
    if (disallowed !== null) return disallowed;
  }

  for (const mark of node.marks ?? []) {
    // Marks are checked against a separate whitelist that includes all
    // standard TipTap inline decoration types (bold, italic, link, etc.).
    if (mark.type !== undefined && !ALLOWED_TIPTAP_MARK_TYPES.has(mark.type)) {
      return mark.type;
    }
  }

  return null;
}

function isValidDesignJsonValue(value: unknown): { valid: boolean; offendingType?: string } {
  if (value === null || value === undefined) {
    return { valid: true }; // optional field — null/undefined is allowed
  }

  if (typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false };
  }

  const root = value as TipTapNode;

  if (root.type !== 'doc') {
    return { valid: false };
  }

  const offendingType = findDisallowedNodeType(root);
  if (offendingType !== null) {
    return { valid: false, offendingType };
  }

  return { valid: true };
}

/**
 * Class-validator decorator that ensures a designJson field contains a valid
 * TipTap JSON document with only whitelisted node types.
 *
 * Usage:
 *   @IsOptional()
 *   @IsObject()
 *   @IsValidDesignJson()
 *   designJson?: Record<string, unknown>;
 */
export function IsValidDesignJson(options?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isValidDesignJson',
      target: object.constructor,
      propertyName,
      options: {
        message: (args) => {
          const result = isValidDesignJsonValue(args.value as unknown);
          if (result.offendingType) {
            return `designJson contains disallowed node type: ${result.offendingType}`;
          }
          return 'designJson must be a valid TipTap document with type "doc" at root';
        },
        ...options,
      },
      validator: {
        validate(value: unknown) {
          return isValidDesignJsonValue(value).valid;
        },
      },
    });
  };
}
