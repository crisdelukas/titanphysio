/* Titan Physio — footer skin (WebGL)
   A transparent layer over the footer light (style.css .footer__light, unchanged): the normal map
   (assets/img/footer-skin-normal.webp, made from the height map) is lit by the same light that follows
   the cursor, so the body's relief appears only where the light is — ridges catch a little warm light,
   hollows a little shadow — and nothing shows anywhere else.
   No blend modes: the canvas fades in only after its first real frame.
   Without WebGL, or with reduced motion, nothing loads and the footer stays as it was.
   main.js calls window.titanSkin.render(x, y, lightWidth) with the light centre in footer pixels. */
(() => {
  const footer = document.querySelector('.site-footer');
  const canvas = footer && footer.querySelector('.footer__skin');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SKIN = {
    relief: 1.0,      // strength of the relief (normal map intensity)
    light: .8,        // how much the ridges catch the light
    shade: .6,        // how much the hollows darken
    sheen: .08,       // a very soft satin highlight
    gloss: 14,        // highlight spread (lower = softer, more matte)
    height: .55,      // light height above the surface, as a fraction of the relief radius
    reach: .36,       // radius of the relief, as a fraction of the light's width
    warm: [1.0, .86, .68],  // colour of the lit ridges
    deep: [.24, .06, .02]   // colour of the hollows (dark terracotta)
  };

  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;

  const vs = `attribute vec2 p; varying vec2 vUv;
    void main(){ vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
  // A transparent layer over the CSS light: lit ridges add a little warm light, hollows a little shadow.
  const fs = `precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uN; uniform vec2 uRes, uLight; uniform float uR;
    uniform vec4 uCover; uniform float uRelief, uLightK, uShadeK, uSheen, uGloss, uH; uniform vec3 uWarm, uDeep;
    void main(){
      vec2 p = vUv * uRes;                                    // pixel position, y down
      vec2 d = uLight - p;
      vec3 n = texture2D(uN, vUv * uCover.xy + uCover.zw).rgb * 2. - 1.;
      n = normalize(vec3(n.xy * uRelief, n.z));               // normal map: OpenGL convention (y up)
      vec3 L = normalize(vec3(d.x, -d.y, uH * uR));
      float fall = exp(-dot(d, d) / (uR * uR));               // nothing outside the light
      float relief = dot(n, L) - L.z;                         // shading relative to a flat surface
      vec3 Hv = normalize(L + vec3(0., 0., 1.));
      float spec = max(pow(max(dot(n, Hv), 0.), uGloss) - pow(Hv.z, uGloss), 0.);
      float lit = (max(relief, 0.) * uLightK + spec * uSheen) * fall;
      float shade = max(-relief, 0.) * uShadeK * fall;
      float a = clamp(lit + shade, 0., 1.);
      vec3 c = (uWarm * lit + uDeep * shade) / max(lit + shade, 1e-4);
      gl_FragColor = vec4(c * a, a);                          // premultiplied alpha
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
  const u = {}; ['uN','uRes','uLight','uR','uCover','uRelief','uLightK','uShadeK','uSheen','uGloss','uH','uWarm','uDeep'].forEach(k => u[k] = U(k));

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
    gl.uniform1f(u.uR, lw * SKIN.reach * dpr);
    gl.uniform4f(u.uCover, ...cover);
    gl.uniform1f(u.uRelief, SKIN.relief); gl.uniform1f(u.uLightK, SKIN.light); gl.uniform1f(u.uShadeK, SKIN.shade);
    gl.uniform1f(u.uSheen, SKIN.sheen); gl.uniform1f(u.uGloss, SKIN.gloss); gl.uniform1f(u.uH, SKIN.height);
    gl.uniform3f(u.uWarm, ...SKIN.warm); gl.uniform3f(u.uDeep, ...SKIN.deep);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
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
