const inicio = document.getElementById("fecha-inicio");
const fin = document.getElementById("fecha-fin");
const syncMirror = () => {
  document.getElementById("fecha-inicio-2").textContent = inicio.textContent;
  document.getElementById("fecha-fin-2").textContent = fin.textContent;
};
syncMirror();
const mirror = new MutationObserver(syncMirror);
[inicio, fin].forEach((node) => mirror.observe(node, { childList: true, characterData: true, subtree: true }));
