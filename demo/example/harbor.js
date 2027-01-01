// What the pages of the harbor office do once they stand.
const all = what => document.querySelectorAll(what);
const time = moment => moment.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const clock = () => all('[data-clock]').forEach(e => (e.textContent = time(new Date())));
clock();
setInterval(clock, 1000);

all('[data-tide]').forEach(async e => {
  const { high } = await (await fetch(e.dataset.tide)).json();
  const minutes = Math.round((new Date(high) - Date.now()) / 60000);
  e.textContent = `High water is at ${time(new Date(high))}, in ${Math.floor(minutes / 60)} h ${minutes % 60} min.`;
});

addEventListener('input', async e => {
  if (e.target.name !== 'q') return;
  const { names } = await (await fetch(`/names.json?q=${encodeURIComponent(e.target.value)}`)).json();
  document
    .querySelector('#names')
    .replaceChildren(
      ...names.map(one => Object.assign(document.createElement('option'), { value: one.name, textContent: one.kind })),
    );
});

addEventListener('click', async e => {
  const light = e.target.closest('[data-light]');
  const bell = e.target.closest('[data-bell]');
  if (light) {
    const answer = await fetch('/lamp', { method: 'POST', body: new URLSearchParams({ light: light.dataset.light }) });
    document.querySelector('#lamp').innerHTML = await answer.text();
  }
  if (bell) {
    const answer = await fetch(bell.dataset.bell, { method: 'POST' });
    document.querySelector('[data-rang]').textContent = answer.ok ? 'She heard it.' : '';
  }
});
