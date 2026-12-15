(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var canvas = document.createElement("canvas");
  canvas.id = "moire-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);

  var gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });

  if (gl) {
    initWebGL(gl);
  } else {
    initCanvas2D(canvas);
  }

  function initWebGL(gl) {
    var vsSource = [
      "attribute vec2 a_pos;",
      "void main() {",
      "  gl_Position = vec4(a_pos, 0.0, 1.0);",
      "}"
    ].join("\n");

    var fsSource = [
      "precision highp float;",
      "uniform vec2 u_res;",
      "uniform float u_time;",
      "",
      "float grating(float phase) {",
      "  float s = 0.5 + 0.5 * sin(phase);",
      "  return smoothstep(0.36, 0.64, s);",
      "}",
      "",
      "void main() {",
      "  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);",
      "  vec2 q = (gl_FragCoord.xy / u_res) * 2.0 - 1.0;",
      "  float t = u_time * 0.06;",
      "",
      "  // Non-uniform spatial warps",
      "  float w1 = 0.025 * sin(p.x * 2.7 + p.y * 2.1 + t)",
      "           + 0.014 * cos(p.y * 4.5 - p.x * 1.8 - t * 0.7);",
      "  float w2 = 0.028 * cos(p.x * 2.1 - p.y * 3.3 - t * 0.85)",
      "           + 0.018 * sin(length(p - vec2(0.28 * sin(t * 0.4), 0.22 * cos(t * 0.3))) * 5.2 - t * 0.5);",
      "",
      "  float a1 = 0.05 + 0.04 * sin(t * 0.35);",
      "  float a2 = -0.04 + 0.05 * cos(t * 0.29);",
      "  vec2 d1 = vec2(cos(a1), sin(a1));",
      "  vec2 d2 = vec2(cos(a2), sin(a2));",
      "",
      "  float scale = min(u_res.x, u_res.y);",
      "  float freq1 = 1.55 * scale;",
      "  float freq2 = 1.62 * scale;",
      "",
      "  float g1 = grating((dot(p, d1) + w1) * freq1 + t * 2.4);",
      "  float g2 = grating((dot(p, d2) + w2) * freq2 - t * 1.9);",
      "",
      "  // Shimmering moire on the sides only (behind the solid terminal column)",
      "  float base = g1 * g2;",
      "  float crest = base * base * base;",
      "  float shimmer = 0.65 + 0.35 * sin(p.x * 5.0 - p.y * 4.0 + t * 3.2);",
      "  float pattern = base * 0.45 + crest * shimmer * 0.85;",
      "",
      "  float side = smoothstep(0.45, 1.55, abs(q.x));",
      "  float alpha = pattern * 0.115 * side;",
      "",
      "  gl_FragColor = vec4(vec3(alpha), alpha);",
      "}"
    ].join("\n");

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }

    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    var posLoc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, "u_res");
    var uTime = gl.getUniformLocation(prog, "u_time");

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    resize();
    window.addEventListener("resize", resize);

    var start = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden) return;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - start) * 0.001);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    requestAnimationFrame(frame);
  }

  function initCanvas2D(canvas) {
    var ctx = canvas.getContext("2d");
    var CELL = 2;
    var W = 0;
    var H = 0;
    var img = null;
    var last = 0;

    function resize() {
      W = Math.ceil(window.innerWidth / CELL);
      H = Math.ceil(window.innerHeight / CELL);
      canvas.width = W;
      canvas.height = H;
      img = ctx.createImageData(W, H);
    }

    resize();
    window.addEventListener("resize", resize);

    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || now - last < 40) return;
      last = now;

      var t = now * 0.00005;
      var minDim = Math.min(W, H);
      var data = img.data;

      var a1 = 0.05 + 0.04 * Math.sin(t * 0.35);
      var a2 = -0.04 + 0.05 * Math.cos(t * 0.29);
      var c1 = Math.cos(a1), s1 = Math.sin(a1);
      var c2 = Math.cos(a2), s2 = Math.sin(a2);
      var freq1 = 1.55 * minDim;
      var freq2 = 1.62 * minDim;

      var idx = 0;
      for (var y = 0; y < H; y++) {
        var py = (y - 0.5 * H) / minDim;
        var qy = (y / H) * 2 - 1;
        for (var x = 0; x < W; x++) {
          var px = (x - 0.5 * W) / minDim;
          var qx = (x / W) * 2 - 1;
          var w1 = 0.025 * Math.sin(px * 2.7 + py * 2.1 + t) + 0.014 * Math.cos(py * 4.5 - px * 1.8 - t * 0.7);
          var w2 = 0.028 * Math.cos(px * 2.1 - py * 3.3 - t * 0.85);
          var g1 = 0.5 + 0.5 * Math.sin((px * c1 + py * s1 + w1) * freq1 + t * 2.4);
          var g2 = 0.5 + 0.5 * Math.sin((px * c2 + py * s2 + w2) * freq2 - t * 1.9);
          var base = g1 * g2;
          var pattern = base * 0.45 + base * base * base * 0.65;
          var side = Math.min(1, Math.max(0, (Math.abs(qx) - 0.65) / 0.35));
          var a = Math.floor(pattern * 0.08 * side * 255);
          data[idx++] = 255;
          data[idx++] = 255;
          data[idx++] = 255;
          data[idx++] = a;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    requestAnimationFrame(frame);
  }
})();
