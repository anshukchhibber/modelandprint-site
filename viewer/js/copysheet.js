import { el } from './dom.js';

// "Start from one like this": ONE sheet for Home's examples and cards AND the
// library's cards (Polish1 item 4). It knows no app state: the caller gives
// the two server calls and what to do when the copy is made.
//   hooks.dry()        -> {name}   the suggested name (dry run)
//   hooks.make(name)   -> {name}   makes the copy; throws an Error with words
//   hooks.done(result)             after the copy: open it, tell the person
// A copy is its own project; changing it never changes the original.
let copying = false;

async function copySheet(proj, hooks) {
  if (copying) return;
  copying = true;
  // The sheet opens AT ONCE and says it is finding a name (E2E: the click
  // waited on the name in silence - 10 s and more while the server was busy -
  // and the sheet then opened over whatever page the person had moved to)
  const input = el('input', { type: 'text', id: 'copyName', value: '', maxlength: '60',
    'aria-describedby': 'copyNote', disabled: '', placeholder: 'Finding a free name…' });
  const err = el('p', { class: 'cpErr', role: 'alert', hidden: '' });
  const go = el('button', { type: 'button', class: 'primary', text: 'Make my copy', disabled: '' });
  const no = el('button', { type: 'button', text: 'Cancel' });
  const dlg = el('dialog', { class: 'appDlg copyDlg', 'aria-modal': 'true', 'aria-labelledby': 'copyT' },
    el('h2', { id: 'copyT', text: 'Start from ' + proj }),
    el('div', { class: 'appDlgBody' },
      el('p', { text: 'You get a project of your own, a copy of this one:' }),
      el('ul', {}, ['the same pieces, sliders and print checks',
        'its print files, test piece and print guide',
        'the values it has now (your kept changes too)'].map(t => el('li', { text: t }))),
      el('p', { text: 'Changing your copy never changes ' + proj + '. No AI step: it is ready in a few seconds.' }),
      el('label', { for: 'copyName', text: 'Name' }), input,
      el('p', { class: 'cpNote', id: 'copyNote', text: 'The name cannot be changed later, so pick it now.' }),
      err),
    el('div', { class: 'appDlgBtns' }, no, go));
  const close = () => { dlg.close(); dlg.remove(); copying = false; };
  no.onclick = close;
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  go.onclick = async () => {
    go.disabled = true;
    err.hidden = true;
    try {
      const r = await hooks.make(input.value.trim());
      close();
      await hooks.done(r);
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      go.disabled = false;
      input.focus();
    }
  };
  dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === input) go.click(); });
  document.body.append(dlg);
  dlg.showModal();
  dlg.dataset.busy = '1';
  let name = '';
  try {
    name = (await hooks.dry()).name;
  } catch (e) {
    if (!dlg.isConnected) return;          // they cancelled while it looked
    close();
    if (hooks.fail) hooks.fail('Cannot copy ' + proj + ': ' + e.message);
    return;
  }
  if (!dlg.isConnected) return;            // cancelled while it looked
  delete dlg.dataset.busy;
  input.value = name;
  input.disabled = false;
  input.placeholder = '';
  go.disabled = false;
  input.focus();
  input.select();
}

export { copySheet };
