import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import './legal-print.css';

export default function LegalPrintSheet({ document }) {
  return createPortal(
    <section className="legal-print-sheet" aria-label="Published legal document reference">
      <header className="legal-print-brand">
        <img src="/icons/smartbridge-192.png" alt="" />
        <div><strong>SmartBridge FET</strong><br/>TECH AND GUARD (Pty) Ltd<br/>Legal and governance</div>
      </header>
      <div className="legal-print-version">Published text · Version {document.version}</div>
      <article><ReactMarkdown>{document.content}</ReactMarkdown></article>
      <footer>Printed reference of the published text. Printing or saving this copy does not record acceptance or verify consent.</footer>
    </section>, window.document.body
  );
}
