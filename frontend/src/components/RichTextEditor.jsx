import { FileText, Undo2, Redo2 } from 'lucide-react';
import React, { useCallback } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Placeholder from '@tiptap/extension-placeholder';
import { common, createLowlight } from 'lowlight';

const lowlight = createLowlight(common);

const outline = new Map([
  ['How I applied', 'How did you find the role and get shortlisted?'],
  ['Interview rounds', 'Describe each round, how long it took and what was tested.'],
  ['Questions and my approach', 'Share a memorable question and how you worked through it.'],
  ['What I learned', 'What went well? What would you do differently next time?'],
  ['Advice for candidates', 'Which topics or resources helped you prepare?'],
]);

export function hasExperience(content) {
  if (!content) return false;
  const hasText = node => Boolean(node.text?.trim()) || node.content?.some(hasText);
  return JSON.parse(content).content?.some(node =>
    !(node.type === 'heading' && outline.has(node.content?.map(n => n.text).join(''))) && hasText(node)
  );
}

const RichTextEditor = ({ content, template = false, onChange, editable = true, placeholder = 'Share your interview experience...' }) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,        // we use CodeBlockLowlight instead
        link: false,             // disable StarterKit's built‑in link if it exists (it doesn't)
      }),
      Link.configure({
        openOnClick: true,
        HTMLAttributes: { class: 'text-indigo-600 dark:text-indigo-400 underline' },
      }),
      CodeBlockLowlight.configure({ lowlight }),
      Placeholder.configure({
        showOnlyCurrent: !template,
        placeholder: ({ editor, pos, node }) => {
          if (!template || node.type !== 'paragraph') return placeholder;
          const previous = editor.state.doc.resolve(pos).nodeBefore;
          return outline.get(previous?.textContent) || (editor.isEmpty ? placeholder : '');
        },
      }),
    ],
    content: content ? (typeof content === 'string' ? JSON.parse(content) : content) : null,
    editorProps: { attributes: { 'aria-label': 'Experience details', role: 'textbox', 'aria-multiline': 'true' } },
    editable,
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      onChange?.(JSON.stringify(json));
    },
  });

  // Insert a link
  const addLink = useCallback(() => {
    const previousUrl = editor?.getAttributes('link').href || '';
    const url = window.prompt('URL', previousUrl);
    if (url) {
      editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
  }, [editor]);

  if (!editor) return null;

  const insertTemplate = () => {
    const sections = Array.from(outline.keys()).flatMap(text => [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] },
      { type: 'paragraph' },
    ]);
    const end = editor.state.doc.content.size;
    const start = editor.isEmpty ? 0 : end;
    editor.chain().insertContentAt({ from: start, to: end }, sections)
      .setTextSelection(start + sections[0].content[0].text.length + 3).focus().run();
  };

  return (
    <div className="story-editor rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/30 backdrop-blur-sm overflow-hidden">
      {editable && (
        <>
        {template && <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50 p-3 dark:bg-indigo-950">
          <button type="button" onClick={insertTemplate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <FileText size={16}/> Insert template
          </button>
          <p className="text-xs text-indigo-900 dark:text-indigo-200">Adds five editable sections below your draft. Prompts stay private.</p>
        </div>}
        <div className="flex flex-wrap gap-1 bg-gray-900/90 dark:bg-gray-900/90 backdrop-blur-md text-white p-2 border-b border-gray-700">
          <button type="button" aria-label="Bold" title="Bold" onClick={() => editor.chain().focus().toggleBold().run()} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('bold') ? 'bg-gray-700' : ''}`}><b>B</b></button>
          <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('heading', { level: 1 }) ? 'bg-gray-700' : ''}`}>H1</button>
          <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('heading', { level: 2 }) ? 'bg-gray-700' : ''}`}>H2</button>
          <span className="w-px bg-gray-600 mx-1" />
          <button type="button" aria-label="Bullet list" title="Bullet list" onClick={() => editor.chain().focus().toggleBulletList().run()} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('bulletList') ? 'bg-gray-700' : ''}`}>•</button>
          <button type="button" aria-label="Numbered list" title="Numbered list" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('orderedList') ? 'bg-gray-700' : ''}`}>1.</button>
          <span className="w-px bg-gray-600 mx-1" />
          <button type="button" aria-label="Insert link" title="Insert link" onClick={addLink} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('link') ? 'bg-gray-700' : ''}`}>🔗</button>
          <button type="button" aria-label="Code block" title="Code block" onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={`p-1.5 hover:bg-gray-700 rounded ${editor.isActive('codeBlock') ? 'bg-gray-700' : ''}`}>{'<>'}</button>
          <button type="button" aria-label="Undo" title="Undo" onClick={() => editor.chain().focus().undo().run()}><Undo2 size={16}/></button>
          <button type="button" aria-label="Redo" title="Redo" onClick={() => editor.chain().focus().redo().run()}><Redo2 size={16}/></button>
        </div>
        </>
      )}
      <EditorContent editor={editor} className="prose dark:prose-invert max-w-none" />
    </div>
  );
};

export default RichTextEditor;