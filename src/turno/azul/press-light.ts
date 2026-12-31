// All moving parts share one draw. vRest keeps the engraving and ink fixed
// in the coordinate system of the part, while vP is its position in the shop.
export const vertexShader = /* glsl */ `
  attribute vec4 tone;
  uniform vec4 uMotion;
  varying vec3 vRest,vN,vP,vPaint;
  flat varying float vSurface;
  mat2 rotatePart(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,s,-s,c);
  }
  void main() {
    float id=floor(tone.a*255.+.5);
    float part=floor(id/16.);
    vSurface=mod(id,16.);
    vPaint=tone.rgb*tone.rgb;
    vRest=position;
    vP=position;
    vN=normal;
    if (part==1. || part==2.) {
      vec2 pin=vec2(36.,-65.);
      float angle=part==1. ? -1.555*(1.-uMotion.y) : mix(-.78,-.06,uMotion.y);
      mat2 m=rotatePart(angle);
      vP.yz=pin+m*(vP.yz-pin);
      vN.yz=m*vN.yz;
    } else if (part==3.) {
      vP.x+=uMotion.x;
    } else if (part==4.) {
      vec2 hub=vec2(-147.,-81.);
      mat2 m=rotatePart(-2.68*uMotion.y);
      vP.xz=hub+m*(vP.xz-hub);
      vN.xz=m*vN.xz;
    } else if (part==5.) {
      vec2 pin=vec2(36.,0.);
      mat2 m=rotatePart(.27*uMotion.z);
      vP.yz=pin+m*(vP.yz-pin)+vec2(22.,6.)*uMotion.z;
      vN.yz=m*vN.yz;
    }
    gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.);
  }
`;

export const fragmentShader = /* glsl */ `
  uniform sampler2D uInk;
  uniform vec4 uMotion;
  uniform vec3 uEye;
  varying vec3 vRest,vN,vP,vPaint;
  flat varying float vSurface;

  float noiseAt(vec2 p) {
    vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z)-.5;
  }
  float maskRect(vec2 p,vec2 halfSize,float blur) {
    vec2 d=abs(p)-halfSize;
    return 1.-smoothstep(-blur,blur,max(d.x,d.y));
  }
  void main() {
    vec2 p=vP.xz;
    vec2 face=vRest.xz;
    float dust=noiseAt(floor((face+.27*vRest.y)*2.7));
    float grain=noiseAt(floor(face*.91));
    vec3 n=normalize(vN);
    vec3 eye=normalize(uEye-vP);
    vec3 light=normalize(vec3(-.61,1.,.37));
    vec3 warm=vec3(1.,.79,.56);
    vec3 cool=vec3(.44,.58,.77);
    float fromStreet=dot(p,vec2(.78,.41))-.4*vP.y;
    float sun=.39+.61*smoothstep(-260.,-50.,fromStreet);
    sun*=1.-.61*smoothstep(125.,190.,fromStreet);
    sun*=1.-.32*maskRect(vec2(fromStreet+176.,0.),vec2(12.,100.),6.);
    float occlusion=1.;
    vec3 pigment=vPaint;
    float spec=.01;
    if (vSurface==1.) {
      float along=face.y+.036*face.x+1.4*sin(face.x*.025);
      float board=mod(along,93.);
      float pores=sin(.79*along+.63*sin(along*.24)+.57*sin(face.x*.045));
      pigment*=.92+.081*pores+.11*grain+.12*dust;
      pigment*=.63+.37*smoothstep(.15,1.9,board);
      spec=.038;
    }
    if (vSurface==2.) {
      // Worn black varnish under a warm arcade and a cool strip of sky.
      float edge=pow(1.-clamp(dot(eye,n),0.,1.),3.);
      pigment*=.97+.24*dust;
      pigment+=vec3(.078,.057,.031)*edge;
      spec=.46;
    }
    if (vSurface==3. || vSurface==8.) {
      pigment*=.96+.12*grain+.12*dust+.038*sin(face.x*2.);
      spec=.71;
    }
    if (vSurface==4.) {
      float fine=1.-smoothstep(.6,1.3,fwidth(face.x));
      pigment*=.93+.18*dust+.12*grain+.082*fine*sin(face.x*4.)*cos(face.y*4.);
    }
    if (vSurface==5.) pigment*=.98+.07*dust;
    if (vSurface==7.) {
      // Type is mirror-set in the case. The spare blue channel stores the
      // individual letters, keeping both spot colours free for the press.
      vec2 cell=(face-vec2(-296.,-45.))/30.;
      vec2 id=floor(cell+.5);
      vec2 letter=(cell-id)*vec2(-1.66,1.39)+.5;
      float ink=texture2D(uInk,(id+clamp(letter,.01,.99))*.2).b;
      pigment*=.28+.96*ink*max(n.y,0.);
      spec=.28;
    }
    if (vSurface==9.) {
      pigment*=.83+.27*dust;
      spec=.16;
    }

    // The top and the mirrored relief share the same plate coordinate.
    // The orange proof stays translucent until the impression is made.
    if (vSurface==6. || vSurface==8.) {
      vec2 uv=face/vec2(180.,100.)+.5;
      float blue=texture2D(uInk,uv).r;
      uv.x-=uMotion.x/180.;
      float orange=texture2D(uInk,uv).g*step(0.,uv.x)*step(uv.x,1.);
      if (vSurface==6.) {
        float top=smoothstep(35.5,35.96,vRest.y);
        pigment=mix(pigment,vec3(.79,.076,.012),orange*mix(.67,1.,uMotion.w)*top);
        pigment=mix(pigment,vec3(.006,.052,.235),blue*top);
        pigment*=.99+.048*dust+.034*grain;
        float edge=min(90.-abs(face.x),50.-abs(face.y));
        pigment*=.71+.29*smoothstep(.1,.9,edge);
        sun=1.-.89*smoothstep(.15,.83,uMotion.y);
        occlusion=1.-.27*smoothstep(.5,.86,uMotion.y);
      } else {
        pigment=mix(pigment,vec3(.93,.12,.018),orange);
        spec*=1.-.83*orange;
      }
    }
    if (vP.y<4.) {
      float press=maskRect(p-vec2(4.,-6.),vec2(119.,95.),9.);
      float foot=maskRect(p-vec2(12.,-12.),vec2(125.,97.),20.);
      float tray=maskRect(p-vec2(-231.,12.),vec2(82.,84.),8.);
      float cards=maskRect(p-vec2(246.,-85.),vec2(100.,57.),12.);
      float gear=1.-smoothstep(39.,63.,length(p-vec2(-137.,-88.)));
      sun*=1.-.84*max(foot,max(gear,max(tray,cards)));
      occlusion*=1.-.51*max(press,max(tray,cards));
    }
    if (vSurface==4. && vP.y>30.) {
      float shadow=maskRect(p-vec2(1.+uMotion.z*9.,0.),vec2(91.,51.),2.+uMotion.z*9.);
      occlusion*=1.-.62*shadow;
    }
    // Long reflections of the portico openings run over the curved castings.
    vec3 reflected=reflect(-eye,n);
    float slot=maskRect(vec2(reflected.x+.42,reflected.y-.44),vec2(.09,.48),.09);
    float glint=pow(max(0.,dot(normalize(light+eye),n)),74.);
    float back=max(0.,dot(n,normalize(vec3(.09,-.77,.65))));
    vec3 bounce=cool*(.43+.36*n.y)+warm*.54*back;
    vec3 direct=warm*max(0.,dot(n,light))*sun;
    vec3 color=pigment*(bounce+direct)*occlusion;
    color+=spec*(warm*glint*sun+cool*.55*slot);
    gl_FragColor=vec4(max(color,vec3(.0)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
