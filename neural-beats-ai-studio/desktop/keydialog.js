const $ = (id) => document.getElementById(id);
$('ok').onclick = async () => { const r = await window.nbDesktop.setKey($('k').value); if (r.ok) window.close(); else $('m').textContent = r.error; };
$('rm').onclick = async () => { await window.nbDesktop.clearKey(); window.close(); };
$('cancel').onclick = () => window.close();
$('k').addEventListener('keydown', (e) => e.key === 'Enter' && $('ok').click());
