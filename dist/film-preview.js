import {previewPixels,getLUT} from './film-engine.js?v=14';

// A video texture and the linear-light cube sampled from the photo transform.
function renderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:true});
  if(!gl)return null;
  const program=gl.createProgram();
  function shader(type,src){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,'#version 300 es\n'+src);
    gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  shader(gl.VERTEX_SHADER,`
    out vec2 uv;
    void main(){
      vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(p*2.-1.,0.,1.); uv=vec2(p.x,1.-p.y);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    precision highp sampler3D;
    uniform sampler2D camera; uniform sampler3D cube;
    uniform float amount; uniform vec4 crop;
    in vec2 uv; out vec4 result;
    vec4 get(ivec3 p){return texelFetch(cube,p,0);}
    float limit(float v,float n){return v<0.?n/(n-v):(v>1.?(1.-n)/(v-n):1.); }
    vec4 plane(ivec3 p, vec2 f){
      return mix(mix(get(p),get(p+ivec3(1,0,0)),f.x),
                 mix(get(p+ivec3(0,1,0)),get(p+ivec3(1,1,0)),f.x),f.y);
    }
    void main(){
      vec3 src=texture(camera,crop.xy+uv*crop.zw).rgb;
      int n=textureSize(cube,0).x-1;
      vec3 p=src*float(n); ivec3 a=min(ivec3(p),ivec3(n-1)); vec3 f=p-vec3(a);
      vec4 q=mix(plane(a,f.xy),plane(a+ivec3(0,0,1),f.xy),f.z);
      float k=min(limit(q.r,q.a),min(limit(q.g,q.a),limit(q.b,q.a)));
      vec3 color=clamp(mix(vec3(q.a),q.rgb,k),0.,1.);
      vec3 lin=mix(src/12.92,pow((src+.055)/1.055,vec3(2.4)),step(.04045,src));
      vec3 v=mix(lin,color,amount);
      result=vec4(mix(v*12.92,1.055*pow(v,vec3(1./2.4))-.055,step(.0031308,v)),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u=name=>gl.getUniformLocation(program,name);
  for(const [unit,target,name,filter] of [[0,gl.TEXTURE_2D,'camera',gl.LINEAR],[1,gl.TEXTURE_3D,'cube',gl.NEAREST]]){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,gl.createTexture());
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,filter);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,axis,gl.CLAMP_TO_EDGE);
    gl.uniform1i(u(name),unit);
  }
  let current='';
  const crop=u('crop'),amount=u('amount');
  return ({source,rect,sw,sh,mirror},id,strength)=>{
    if(gl.isContextLost())throw Error('GPU unavailable');
    if(current!==id){
      const {size,data}=getLUT(id);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA32F,size,size,size,0,gl.RGBA,gl.FLOAT,data);
      current=id;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform4f(crop,(rect.x+(mirror?rect.width:0))/sw,rect.y/sh,(mirror?-1:1)*rect.width/sw,rect.height/sh);
    gl.uniform1f(amount,strength);gl.drawArrays(gl.TRIANGLES,0,3);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Texture unavailable');
  };
}

export function previewController(canvas,read,frameCanvas){
  let gpu,raf=0,stamp='',last=-Infinity;
  function refresh(){stamp='';if(!raf)raf=requestAnimationFrame(draw);}
  function draw(now){
    raf=0;
    const job=read();
    if(!job||document.hidden){canvas.hidden=true;return;}
    const {id,strength,source,sw,sh,rect,live}=job;
    if(live)raf=requestAnimationFrame(draw);
    if(!sw||!sh||!rect?.width||!rect.height||(live&&source.readyState<2)){canvas.hidden=true;return;}
    const key=[id,strength,sw,sh,rect.width,rect.height,job.mirror,live?source.currentTime:source.src].join('|');
    if(key===stamp&&!canvas.hidden)return;
    if(live&&stamp&&now-last<(gpu?33:100))return;
    if(gpu===undefined){
      try{gpu=renderer(canvas);}catch{gpu=null;}
      if(!gpu){const next=canvas.cloneNode();canvas.replaceWith(next);canvas=next;}
    }
    try{
      if(gpu){
        const scale=Math.min(1,1440/Math.max(rect.width,rect.height));
        const w=Math.round(rect.width*scale),h=Math.round(rect.height*scale);
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
        gpu(job,id,strength);canvas.dataset.renderer='gpu';
      }else{
        const base=frameCanvas(live?512:1024);
        canvas.width=base.width;canvas.height=base.height;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(base,0,0);
        const im=ctx.getImageData(0,0,base.width,base.height);
        previewPixels(im.data,id,strength);ctx.putImageData(im,0,0);
        canvas.dataset.renderer='cpu';base.width=1;
      }
      canvas.hidden=false;stamp=key;last=now;
    }catch{
      canvas.hidden=true;
      if(gpu){const next=canvas.cloneNode();canvas.replaceWith(next);canvas=next;gpu=null;refresh();}
    }
  }
  document.addEventListener('visibilitychange',refresh);
  return refresh;
}
