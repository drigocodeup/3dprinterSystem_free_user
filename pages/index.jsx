import Head from 'next/head';
import { useEffect } from 'react';

export default function Home() {
  useEffect(() => {
    import('../src/main.js');
  }, []);

  return (
    <>
      <Head>
        <title>Anet Lab — Controle USB</title>
        <meta name="description" content="Controle USB local e calibração segura para impressora Anet A8 com firmware Repetier." />
        <meta name="theme-color" content="#07130f" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </Head>
      <div id="app" />
    </>
  );
}
