import { useMemo, useEffect, useRef, useCallback } from 'react';
import ReactQuill from 'react-quill';
import toast from 'react-hot-toast';
import 'react-quill/dist/quill.snow.css';
import './RichTextEditor.css';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const RichTextEditor = ({ value, onChange, placeholder, className = '', onSubmitShortcut }) => {
  const quillRef = useRef(null);
  const submitShortcutRef = useRef(onSubmitShortcut);

  useEffect(() => {
    submitShortcutRef.current = onSubmitShortcut;
  }, [onSubmitShortcut]);

  const insertImageFile = useCallback((file, fromPaste = false) => {
    if (!file) return;
    // Verificar tamanho (max 5MB)
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error('Imagem muito grande. Máximo 5MB.');
      return;
    }

    // Converter para base64
    const reader = new FileReader();
    reader.onload = () => {
      const quill = quillRef.current?.getEditor();
      if (quill) {
        const range = quill.getSelection(true) || { index: quill.getLength() };
        quill.insertEmbed(range.index, 'image', reader.result);
        quill.setSelection(range.index + 1);
        if (fromPaste) {
          toast.success('Imagem colada no editor', { duration: 1500 });
        }
      }
    };
    reader.readAsDataURL(file);
  }, []);

  // Suprimir warnings conhecidos do ReactQuill
  useEffect(() => {
    const originalError = console.error;
    console.error = (...args) => {
      if (
        typeof args[0] === 'string' &&
        (args[0].includes('non-boolean attribute `jsx`') ||
         args[0].includes('non-boolean attribute `global`') ||
         args[0].includes('findDOMNode is deprecated'))
      ) {
        return;
      }
      originalError.apply(console, args);
    };

    return () => {
      console.error = originalError;
    };
  }, []);

  // Suporte a Ctrl+V (colar screenshot) e Ctrl+Enter (enviar resposta)
  useEffect(() => {
    const quill = quillRef.current?.getEditor?.();
    const root = quill?.root;
    if (!root) return undefined;

    const handlePaste = (event) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            insertImageFile(file, true);
            return;
          }
        }
      }
    };

    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && submitShortcutRef.current) {
        event.preventDefault();
        submitShortcutRef.current();
      }
    };

    root.addEventListener('paste', handlePaste);
    root.addEventListener('keydown', handleKeyDown);

    return () => {
      root.removeEventListener('paste', handlePaste);
      root.removeEventListener('keydown', handleKeyDown);
    };
  }, [insertImageFile]);

  // Handler para inserir imagem
  const imageHandler = useCallback(() => {
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
      const file = input.files?.[0];
      if (file) {
        insertImageFile(file, false);
      }
    };
  }, [insertImageFile]);

  // Configuração da toolbar com imagem
  const modules = useMemo(() => ({
    toolbar: {
      container: [
        [{ 'header': [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ 'color': [] }, { 'background': [] }],
        [{ 'list': 'ordered'}, { 'list': 'bullet' }],
        [{ 'align': [] }],
        ['link', 'image'],
        ['clean']
      ],
      handlers: {
        image: imageHandler
      }
    }
  }), [imageHandler]);

  const formats = [
    'header',
    'bold', 'italic', 'underline', 'strike',
    'color', 'background',
    'list', 'bullet',
    'align',
    'link',
    'image'
  ];

  return (
    <div className={`w-full relative ${className}`}>
      <div className="w-full relative">
        <ReactQuill
          ref={quillRef}
          theme="snow"
          value={value}
          onChange={onChange}
          modules={modules}
          formats={formats}
          placeholder={placeholder}
          className="bg-white dark:bg-gray-800 rounded-lg"
        />
      </div>
    </div>
  );
};

export default RichTextEditor;
