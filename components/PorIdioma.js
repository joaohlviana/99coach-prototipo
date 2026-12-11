'use client';
// Mostra a versão do idioma do endereço (/en/... inglês, /es/... espanhol, o resto português). Serve à página "não encontrada", que não recebe parâmetros.
import { usePathname } from 'next/navigation';
export default function PorIdioma({ pt, en, es }) { const m = /^\/(en|es)(\/|$)/.exec(usePathname() || ''); return m ? (m[1] === 'es' ? es : en) : pt; }
