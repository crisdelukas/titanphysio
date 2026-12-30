/* Titan Physio — footer skin (WebGL)
   A terracotta skin surface under the footer light: the normal map (assets/img/footer-skin-normal.webp)
   is lit by the same light that follows the cursor, so muscle relief and micro-pores appear only
   where the light is, and the surface is flat terracotta everywhere else.
   The canvas is composited with mix-blend-mode: overlay over the existing CSS light (style.css),
   so the light keeps its look; this only adds relief and a soft satin sheen.
   main.js calls window.titanSkin.render(x, y, radius) with the light centre in footer pixels. */
(() => {
  const footer = document.querySelector('.site-footer');
  const canvas = footer && footer.querySelector('.footer__skin');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SKIN = {
    relief: 1.0,      // strength of the muscle relief (normal map intensity)
    pores: .38,       // how much of the fine micro-pore detail shows (0 = smooth, 1 = full texture)
    contrast: 1.15,   // how strongly the relief shades the light
    sheen: .26,       // satin highlight
    gloss: 26,        // highlight tightness (lower = softer, more satin)
    height: .55,      // light height above the surface, as a fraction of its radius
    reach: .62,       // how far the relief is visible, as a fraction of the light's radius
    tint: [1.0, .78, .56] // warm reflections (multiplied into the shading)
  };

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false });
  if (!gl) return;

  const vs = `attribute vec2 p; varying vec2 vUv;
    void main(){ vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
  const fs = `precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uN; uniform vec2 uRes; uniform vec2 uLight; uniform float uR;
    uniform vec4 uCover; uniform vec2 uTexel; uniform float uPores, uRelief, uContrast, uSheen, uGloss, uH; uniform vec3 uTint;
    void main(){
      vec2 p = vUv * uRes;                                   // pixel position, y down
      vec2 t = vUv * uCover.xy + uCover.zw, o = uTexel * 3.;
      vec3 fine = texture2D(uN, t).rgb;                       // full detail: micro-pores
      vec3 soft = (fine + texture2D(uN, t + vec2(o.x, 0.)).rgb + texture2D(uN, t - vec2(o.x, 0.)).rgb
                  + texture2D(uN, t + vec2(0., o.y)).rgb + texture2D(uN, t - vec2(0., o.y)).rgb) / 5.; // smoothed: muscle shape
      vec3 n = mix(soft, fine, uPores) * 2. - 1.;
      n = normalize(vec3(n.xy * uRelief, n.z));               // normal map: OpenGL convention (y up)
      vec2 d = uLight - p;
      vec3 L = normalize(vec3(d.x, -d.y, uH * uR));
      float fall = exp(-dot(d, d) / (uR * uR));               // soft falloff: nothing outside the light
      float relief = dot(n, L) - L.z;                         // shading relative to a flat surface
      vec3 Hv = normalize(L + vec3(0., 0., 1.));
      float spec = pow(max(dot(n, Hv), 0.), uGloss) - .6 * pow(Hv.z, uGloss); // sheen on the ridges
      float s = (relief * uContrast + spec * uSheen) * fall;
      gl_FragColor = vec4(vec3(.5) + .5 * s * uTint, 1.);     // .5 = neutral for the overlay blend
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
  const u = { N: U('uN'), texel: U('uTexel'), pores: U('uPores'), res: U('uRes'), light: U('uLight'), R: U('uR'), cover: U('uCover'),
    relief: U('uRelief'), contrast: U('uContrast'), sheen: U('uSheen'), gloss: U('uGloss'), H: U('uH'), tint: U('uTint') };

  let tex = null, texAspect = 3, last = null, W = 0, H = 0, dpr = 1;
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
    gl.uniform2f(u.res, W * dpr, H * dpr);
    gl.uniform2f(u.light, last[0] * dpr, last[1] * dpr);
    gl.uniform1f(u.R, last[2] * SKIN.reach * dpr);
    gl.uniform4f(u.cover, ...cover);
    gl.uniform1f(u.pores, SKIN.pores); gl.uniform1f(u.relief, SKIN.relief); gl.uniform1f(u.contrast, SKIN.contrast);
    gl.uniform1f(u.sheen, SKIN.sheen); gl.uniform1f(u.gloss, SKIN.gloss); gl.uniform1f(u.H, SKIN.height);
    gl.uniform3f(u.tint, ...SKIN.tint);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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
      gl.uniform1i(u.N, 0);
      texAspect = img.width / img.height;
      gl.uniform2f(u.texel, 1 / img.width, 1 / img.height);
      resize(); draw();
      canvas.classList.add('is-ready');
    };
    img.src = canvas.dataset.normal;
  };
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
  io.observe(footer);
  addEventListener('resize', () => { resize(); draw(); });

  window.titanSkin = { render(x, y, r) { last = [x, y, r]; draw(); } };
})();
