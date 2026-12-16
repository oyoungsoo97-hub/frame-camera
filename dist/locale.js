export const supportedLanguages=['de','en','ko'];
export function resolveLanguage(saved,languages=['en']) {
  if(supportedLanguages.includes(saved))return saved;
  for(const value of languages){const code=String(value).trim().toLowerCase().split(/[-_]/)[0];if(supportedLanguages.includes(code))return code;}
  return 'en';
}
export function languagePreference(savedMode,savedLanguage,languages=['en']){
 const mode=savedMode==='manual'&&supportedLanguages.includes(savedLanguage)?'manual':'auto';
 return {mode,language:resolveLanguage(mode==='manual'?savedLanguage:null,languages)};
}

// Only the ordered list of supported languages is needed from a native host.
export function deviceLanguages(host=globalThis){
  if(Array.isArray(host.frameDeviceLanguages)&&host.frameDeviceLanguages.length)return host.frameDeviceLanguages;
  const nav=host.navigator;
  if(nav?.languages?.length)return nav.languages;
  if(nav?.language)return [nav.language];
  try{return [Intl.DateTimeFormat().resolvedOptions().locale];}catch{return ['en'];}
}
export function initialLanguage(host=globalThis){
  const languages=deviceLanguages(host);
  try{
    const storage=host.localStorage;
    return languagePreference(storage?.getItem('frame-language-mode'),storage?.getItem('frame-language'),languages);
  }catch{return languagePreference(null,null,languages);}
}
