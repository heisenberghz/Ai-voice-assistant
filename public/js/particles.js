/**
 * JARVIS V3 — Spacetime Coordinate Grid Background
 * Canvas-based animated coordinate field with continuous gravitational wave distortion.
 */

(function () {
  const canvas = document.createElement("canvas");
  canvas.id = "spacetime-canvas";
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.zIndex = "0"; // behind container content
  canvas.style.pointerEvents = "none";
  canvas.style.opacity = "0.75"; // controlled opacity
  document.body.prepend(canvas);

  const ctx = canvas.getContext("2d");
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const gridSize = 45; // grid spacing
  const step = 8;     // precision of grid curvature drawing

  // Gravitational wave lensing warp calculation
  function warp(x, y, cx, cy, time) {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Dynamic ripple representing gravitational waves propagating through spacetime
    const wave = Math.sin(dist * 0.012 - time * 2.0) * 14;
    // Lensing drop-off factor: stronger distortion towards center, fades out towards edges
    const factor = 1 / (1 + dist * 0.0025);
    const offset = wave * factor;

    // Displace coordinates along the vector from center
    return {
      x: x + (dist > 0 ? (dx / dist) * offset : 0),
      y: y + (dist > 0 ? (dy / dist) * offset : 0)
    };
  }

  function animate() {
    ctx.clearRect(0, 0, width, height);

    const time = Date.now() * 0.0015;
    const centerX = width / 2;
    const centerY = height / 2;

    const mainGridSize = 45;
    const subGridSize = 15; // 3 subdivisions per grid block

    // Horizontal grid lines
    for (let y = 0; y < height; y += subGridSize) {
      const isPrimary = (y % mainGridSize === 0);
      ctx.strokeStyle = isPrimary ? "rgba(226, 232, 240, 0.075)" : "rgba(226, 232, 240, 0.018)";
      ctx.lineWidth = isPrimary ? 1.0 : 0.5;

      ctx.beginPath();
      for (let x = 0; x <= width; x += step) {
        const p = warp(x, y, centerX, centerY, time);
        if (x === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Vertical grid lines
    for (let x = 0; x < width; x += subGridSize) {
      const isPrimary = (x % mainGridSize === 0);
      ctx.strokeStyle = isPrimary ? "rgba(226, 232, 240, 0.075)" : "rgba(226, 232, 240, 0.018)";
      ctx.lineWidth = isPrimary ? 1.0 : 0.5;

      ctx.beginPath();
      for (let y = 0; y <= height; y += step) {
        const p = warp(x, y, centerX, centerY, time);
        if (y === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Draw small gravitational lensing singularity at center
    ctx.beginPath();
    ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(226, 232, 240, 0.12)";
    ctx.fill();

    requestAnimationFrame(animate);
  }

  window.addEventListener("resize", () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  animate();
})();
