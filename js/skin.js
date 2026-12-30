/* Titan Physio — footer skin (WebGL)
   Draws the whole footer background: the terracotta base, the same warm light as the CSS version
   (style.css .footer__light), and a skin surface lit by it. The normal map
   (assets/img/footer-skin-normal.webp) gives muscle relief and micro-pores; they only appear where
   the light is, and the surface is plain terracotta everywhere else.
   Once the first frame is drawn the canvas fades in over the CSS light, which then hides.
   Without WebGL, or with reduced motion, nothing loads and the CSS light stays as it was.
   main.js calls window.titanSkin.render(x, y, lightWidth) with the light centre in footer pixels. */
(() => {
  const footer = document.querySelector('.site-footer');
  const canvas = footer && footer.querySelector('.footer__skin');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SKIN = {
    relief: .9,       // strength of the muscle relief and pores (normal map intensity)
    contrast: 1.1,    // how strongly the relief shades the light
    sheen: .24,       // satin highlight on the ridges
    gloss: 24,        // highlight tightness (lower = softer, more satin)
    height: .5,       // light height above the surface, as a fraction of the relief radius
    reach: .31,       // radius of the relief, as a fraction of the light's width
    tint: [1.0, .8, .6] // warm reflections
  };

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return;

  const vs = `attribute vec2 p; varying vec2 vUv;
    void main(){ vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
  const fs = `precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uN; uniform vec2 uRes, uLight; uniform float uLw, uBlur, uR;
    uniform vec4 uCover; uniform float uRelief, uContrast, uSheen, uGloss, uH; uniform vec3 uTint;
    const vec3 BASE = vec3(104., 31., 12.) / 255.;
    // the CSS light: radial gradient (circle, farthest-corner) clipped to a circle, blurred, opacity .72
    vec4 halo(float d){
      float f = d / (uLw * .7071);
      vec4 c0 = vec4(255.,210.,118.,255.)/255., c1 = vec4(255.,180.,73.,255.)/255., c2 = vec4(249.,141.,37.,255.)/255.,
           c3 = vec4(231.,90.,19.,.85*255.)/255., c4 = vec4(169.,55.,17.,.3*255.)/255., c5 = vec4(169.,55.,17.,0.)/255.;
      vec4 c = mix(c0, c1, smoothstep(0., .23, f));
      c = mix(c, c2, smoothstep(.23, .43, f));
      c = mix(c, c3, smoothstep(.43, .62, f));
      c = mix(c, c4, smoothstep(.62, .82, f));
      c = mix(c, c5, smoothstep(.82, 1., f));
      c.a *= 1. - smoothstep(uLw * .5 - 2.2 * uBlur, uLw * .5 + 2.4 * uBlur, d);
      c.a *= .72;
      return c;
    }
    vec3 overlay(vec3 a, vec3 b){ return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, a)); }
    void main(){
      vec2 p = vUv * uRes;                                    // pixel position, y down
      vec2 d = uLight - p;
      vec4 h = halo(length(d));
      vec3 col = mix(BASE, h.rgb, h.a);
      vec3 n = texture2D(uN, vUv * uCover.xy + uCover.zw).rgb * 2. - 1.;
      n = normalize(vec3(n.xy * uRelief, n.z));               // normal map: OpenGL convention (y up)
      vec3 L = normalize(vec3(d.x, -d.y, uH * uR));
      float fall = exp(-dot(d, d) / (uR * uR));               // relief fades out with the light
      float relief = dot(n, L) - L.z;                         // shading relative to a flat surface
      vec3 Hv = normalize(L + vec3(0., 0., 1.));
      float spec = pow(max(dot(n, Hv), 0.), uGloss) - .6 * pow(Hv.z, uGloss);
      float s = (relief * uContrast + spec * uSheen) * fall;
      gl_FragColor = vec4(overlay(col, vec3(.5) + .5 * s * uTint), 1.);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const u = {}; ['uN','uRes','uLight','uLw','uBlur','uR','uCover','uRelief','uContrast','uSheen','uGloss','uH','uTint'].forEach(k => u[k] = U(k));

  let tex = null, texAspect = 3, last = null, W = 0, H = 0, dpr = 1, shown = false;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = footer.clientWidth; H = footer.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const draw = () => {
    if (!tex || !last) return;
    if (footer.clientWidth !== W || footer.clientHeight !== H) resize();
    const a = W / H;                                          // cover the footer with the texture
    const cover = a < texAspect ? [a / texAspect, 1, (1 - a / texAspect) / 2, 0] : [1, texAspect / a, 0, (1 - texAspect / a) / 2];
    const [x, y, lw] = last;
    gl.uniform2f(u.uRes, W * dpr, H * dpr);
    gl.uniform2f(u.uLight, x * dpr, y * dpr);
    gl.uniform1f(u.uLw, lw * dpr);
    gl.uniform1f(u.uBlur, Math.min(48, Math.max(15, innerWidth * .03)) * dpr);  // same blur as the CSS light
    gl.uniform1f(u.uR, lw * SKIN.reach * dpr);
    gl.uniform4f(u.uCover, ...cover);
    gl.uniform1f(u.uRelief, SKIN.relief); gl.uniform1f(u.uContrast, SKIN.contrast);
    gl.uniform1f(u.uSheen, SKIN.sheen); gl.uniform1f(u.uGloss, SKIN.gloss); gl.uniform1f(u.uH, SKIN.height);
    gl.uniform3f(u.uTint, ...SKIN.tint);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!shown) { shown = true; requestAnimationFrame(() => footer.classList.add('has-skin')); } // fade in only after a real frame
  };

  // load the normal map only when the footer comes near the screen
  const load = () => {
    const img = new Image();
    img.onload = () => {
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(u.uN, 0);
      texAspect = img.width / img.height;
      resize(); draw();
    };
    img.src = canvas.dataset.normal;
  };
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
  io.observe(footer);
  addEventListener('resize', () => { resize(); draw(); });

  window.titanSkin = { render(x, y, lightWidth) { last = [x, y, lightWidth]; draw(); } };
})();
