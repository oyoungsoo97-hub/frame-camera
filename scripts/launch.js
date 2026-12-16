import {initialLanguage} from '../dist/locale.js';
import {beginCamera} from '../dist/startup.js';

// In the first HTML bytes, before styles, the main module or the gallery.
document.documentElement.lang=initialLanguage().language;
if(!document.hidden && (isSecureContext || location.protocol==='capacitor:') && navigator.mediaDevices?.getUserMedia){
  const session=beginCamera();
  const release=()=>{
    window.removeEventListener('pagehide',cancel);
    document.removeEventListener('visibilitychange',onVisibility);
    clearTimeout(deadline);
    delete window.frameTakeLaunch;
    delete window.framePreview;
  };
  const cancel=()=>{release();session.cancel();};
  const onVisibility=()=>{if(document.hidden)cancel();};
  // A truncated page must never leave a newly granted stream running.
  const deadline=setTimeout(cancel,30000);
  window.addEventListener('pagehide',cancel);
  document.addEventListener('visibilitychange',onVisibility);
  window.framePreview=session.preview;
  window.frameTakeLaunch=()=>{release();return session;};
}
