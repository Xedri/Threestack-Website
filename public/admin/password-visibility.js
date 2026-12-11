'use strict';
document.querySelectorAll('.password-wrap').forEach(w=>{
 const input=w.querySelector('input'),button=w.querySelector('button'),slash=w.querySelector('.eye-slash');
 function setVisible(visible){input.type=visible?'text':'password';button.setAttribute('aria-pressed',String(visible));button.setAttribute('aria-label',visible?'Hide password':'Show password');slash.toggleAttribute('hidden',!visible);}
 button.addEventListener('click',()=>setVisible(input.type==='password'));
 input.form?.addEventListener('reset',()=>setVisible(false));
 input.form?.addEventListener('submit',()=>setVisible(false));
 document.querySelector('#logout')?.addEventListener('click',()=>setVisible(false));
});
