import { Node, NodeViewWrapper, NodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import React from 'react';

/**
 * Custom iframe extension for PDF viewer embeds.
 *
 * Uses a React NodeView to render the iframe interactively in the editor.
 * The iframe is wrapped in a div with data-pdf-embed attribute for consistency.
 */

// AUD-47: an iframe src must be https and either same-origin (backend
// /storage PDFs) or a known embed provider — javascript:/data:/external
// hosts are refused in the editor view.
const ALLOWED_EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'docs.google.com',
  'drive.google.com',
  'www.google.com',
]);

function isSafeEmbedSrc(src: unknown): boolean {
  if (typeof src !== 'string' || src === '') return false;

  try {
    const url = new URL(src);
    if (url.protocol !== 'https:') return false;

    const host = url.hostname.toLowerCase();

    return host === window.location.hostname || ALLOWED_EMBED_HOSTS.has(host);
  } catch {
    return false;
  }
}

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
        {isSafeEmbedSrc(node.attrs.src) ? (
          <iframe
            src={node.attrs.src as string}
            width={node.attrs.width || '100%'}
            height={node.attrs.height || '600'}
            style={iframeStyle}
            title={node.attrs.title || 'PDF viewer'}
          />
        ) : (
          <div style={{ padding: '0.5rem', color: '#b91c1c', fontSize: '0.75rem' }}>
            Sumber embed tidak diizinkan (AUD-47).
          </div>
        )}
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
