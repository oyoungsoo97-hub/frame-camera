import {initialLanguage,supportedLanguages} from './locale.js?v=30';
function display(){
  const requested=location.hash.slice(1);
  const lang=supportedLanguages.includes(requested)?requested:initialLanguage().language;
  document.documentElement.lang=lang;document.documentElement.dataset.localized='';
  for(const section of document.querySelectorAll('article'))section.hidden=section.lang!==lang;
  const heading=document.querySelector('article[lang="'+lang+'"] h2').textContent;
  document.querySelector('h1').textContent=heading;
  document.title='FRAME · '+heading;
  for(const link of document.querySelectorAll('nav a')){
    if(link.hash==='#'+lang)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  window.scrollTo(0,0);
}
display();
window.addEventListener('hashchange',display);
window.addEventListener('languagechange',display);
