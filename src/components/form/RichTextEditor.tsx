import { useState } from 'react';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { decodeHtmlEntities } from '../../utils/html';

const TOOLBAR = [
  ['bold', 'italic', 'underline', 'strike'],
  [{ list: 'ordered' }, { list: 'bullet' }],
  ['link', 'clean'],
];

// Quill 2's semantic HTML (proper <ul>/<ol> lists, which emails need) turns
// every space into &nbsp;, so long lines would never wrap in an email. The
// editor keeps its own HTML; what goes out has normal spaces.
const withSpaces = (html: string) => html.replace(/&nbsp;/g, ' ');

export default function RichTextEditor({
  value,
  onChange,
  placeholder,
  minHeight = 200,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  minHeight?: number;
}) {
  // The editor's own copy of the HTML. Feeding the cleaned value back in
  // would differ from what Quill holds and reset the editor while typing.
  const [inner, setInner] = useState(() => decodeHtmlEntities(value));
  // A new value from outside (e.g. a template was picked): load it.
  const [lastSent, setLastSent] = useState(value);
  if (value !== lastSent) {
    setLastSent(value);
    if (value !== withSpaces(inner)) setInner(decodeHtmlEntities(value));
  }

  return (
    <div
      className="rich-text-editor overflow-hidden rounded border bg-white dark:bg-gray-800"
      style={{ '--rte-min-height': `${minHeight}px` } as React.CSSProperties}
    >
      <ReactQuill
        theme="snow"
        value={inner}
        onChange={(html) => {
          setInner(html);
          const out = withSpaces(html);
          setLastSent(out);
          onChange(out);
        }}
        placeholder={placeholder}
        modules={{ toolbar: TOOLBAR }}
      />
    </div>
  );
}
