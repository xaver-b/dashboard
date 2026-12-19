import { marked } from 'marked';
import DOMPurify from 'dompurify';
marked.setOptions({ gfm: true, breaks: true });
export const md = text => DOMPurify.sanitize(marked.parse(String(text || '')));
