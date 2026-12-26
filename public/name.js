const $ = (id) => document.getElementById(id);

const saved = localStorage.getItem('dobble_name');
if (saved) $('nameInput').value = saved;

$('nameContinue').onclick = () => {
  const name = $('nameInput').value.trim();
  if (name.length < 2) {
    $('nameMsg').textContent = 'Ник должен быть хотя бы 2 символа';
    return;
  }
  localStorage.setItem('dobble_name', name);
  sessionStorage.setItem('dobble_name', name);
  location.href = 'menu.html';
};

$('nameInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('nameContinue').click();
});
