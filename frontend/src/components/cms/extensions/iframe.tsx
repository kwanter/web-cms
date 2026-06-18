import { Node, NodeViewWrapper, NodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import React from 'react';

/**
 * Custom iframe extension for PDF viewer embeds.
 *
 * Uses a React NodeView to render the iframe interactively in the editor.
 * The iframe is wrapped in a div with data-pdf-embed attribute for consistency.
 */

const IframeComponent = ({ node }: NodeViewProps) => {
  // Parse style string to object, or use default
  const parseStyle = (styleStr: string | null) => {
    if (!styleStr) return { display: 'block', border: 'none' } as React.CSSProperties;

    const styles: Record<string, string> = {};
    styleStr.split(';').forEach(rule => {
      const [property, value] = rule.split(':').map(s => s.trim());
      if (property && value) {
        // Convert kebab-case to camelCase
        const camelCase = property.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        styles[camelCase] = value;
      }
    });
    return styles as React.CSSProperties;
  };

  const iframeStyle = parseStyle(node.attrs.style);

  return (
    <NodeViewWrapper className="pdf-embed-wrapper" data-drag-handle>
      <div
        style={{
          position: 'relative' as const,
          width: '100%',
          margin: '1rem 0',
          border: '1px solid #e2e8f0',
          borderRadius: '0.375rem',
          overflow: 'hidden',
          backgroundColor: '#f8fafc',
        }}
      >
        <div
          style={{
            padding: '0.5rem',
            backgroundColor: '#f1f5f9',
            borderBottom: '1px solid #e2e8f0',
            fontSize: '0.875rem',
            color: '#64748b',
            fontWeight: 500,
          }}
        >
          📄 PDF Viewer
        </div>
        <iframe
          src={node.attrs.src}
          width={node.attrs.width || '100%'}
          height={node.attrs.height || '600'}
          style={iframeStyle}
          title={node.attrs.title || 'PDF viewer'}
        />
      </div>
    </NodeViewWrapper>
  );
};

export const IframeExtension = Node.create({
  name: 'iframe',

  group: 'block',

  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      width: { default: null },
      height: { default: null },
      style: { default: null },
      title: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-pdf-embed] iframe' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      { 'data-pdf-embed': '' },
      ['iframe', HTMLAttributes],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(IframeComponent);
  },
});
