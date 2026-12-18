import {applyFilmPixels} from './film-engine.js?v=16';
self.onmessage=({data:{requestId,buffer,id,strength}})=>{try{const pixels=new Uint8ClampedArray(buffer);applyFilmPixels(pixels,id,strength);self.postMessage({requestId,buffer:pixels.buffer},[pixels.buffer]);}catch(error){self.postMessage({requestId,error:error.message});}};
