import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function MeetingDocumentDownload({ url, name, className, children }) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setFailed(false);
    setDownloading(true);
    try {
      const fileUrl = new URL(url);
      const projectUrl = new URL(import.meta.env.VITE_SUPABASE_URL);
      const route = /^\/storage\/v1\/object\/(?:public|sign|authenticated)\/meeting-documents\/(.+)$/;
      const path = fileUrl.origin === projectUrl.origin && fileUrl.pathname.match(route)?.[1];
      let blob;
      if (path) {
        const { data } = await supabase.storage.from('meeting-documents').download(decodeURIComponent(path));
        blob = data;
      }
      if (!blob) {
        if (fileUrl.protocol !== 'https:' && fileUrl.protocol !== 'http:') throw new Error('URL inválida');
        const response = await fetch(fileUrl, { credentials: 'omit' });
        if (!response.ok) throw new Error('Documento no disponible');
        blob = await response.blob();
      }
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = name || 'Acta';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="shrink-0">
      <button type="button" onClick={download} disabled={downloading} className={className}
        aria-label={`Descargar ${name || 'acta'}`} title="Descargar acta">
        {downloading ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
        {children}
      </button>
      {failed && <p role="alert" className="mt-1 text-[10px] text-red-600">No se pudo descargar el acta. Comprueba el acceso al archivo o vuelve a intentarlo.</p>}
    </div>
  );
}
