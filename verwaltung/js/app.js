/* Nur für den Umstieg vom 28.12.2026, danach entbehrlich: Browser mit einer früheren Fassung von Boulder liefern unter dieser Adresse
   deren Startseite, und die sucht ihre Skripte hier. Die neue Fassung holen und noch einmal laden, dann erscheint die Verwaltung. */
(async () => {
  let neu = false; const lade = () => { if (!neu) { neu = true; location.reload(); } };
  navigator.serviceWorker.addEventListener('controllerchange', lade);
  document.getElementById('haupt').textContent = 'Die Verwaltung wird geladen';
  await (await navigator.serviceWorker.getRegistration())?.update();
})();
