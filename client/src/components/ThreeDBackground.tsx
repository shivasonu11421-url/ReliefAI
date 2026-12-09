import React, { useEffect, useRef } from 'react';

interface ThreeDBackgroundProps {
  enabled?: boolean;
}

export const ThreeDBackground: React.FC<ThreeDBackgroundProps> = ({ enabled = true }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    // Smoothly interpolated normalized pointer (-1 to +1) + raw pixel coords
    let targetNx = 0;
    let targetNy = 0;
    let nx = 0;
    let ny = 0;
    let pointerPxX = width * 0.65;
    let pointerPxY = height * 0.4;

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const onMouseMove = (e: MouseEvent) => {
      targetNx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetNy = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerPxX = e.clientX;
      pointerPxY = e.clientY;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') targetNx = Math.max(-1, targetNx - 0.18);
      if (e.key === 'ArrowRight') targetNx = Math.min(1, targetNx + 0.18);
      if (e.key === 'ArrowUp') targetNy = Math.max(-1, targetNy - 0.18);
      if (e.key === 'ArrowDown') targetNy = Math.min(1, targetNy + 0.18);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    // 3D floating telemetry particles
    const particles = Array.from({ length: 85 }, () => ({
      x: (Math.random() - 0.5) * 2000,
      y: (Math.random() - 0.5) * 1100,
      z: Math.random() * 900 + 100,
      speed: Math.random() * 0.65 + 0.25,
    }));

    // 3D globe points (Fibonacci sphere)
    const spherePoints: Array<{ x: number; y: number; z: number; highlight: boolean }> = [];
    const N = 160;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      spherePoints.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        highlight: i % 10 === 0,
      });
    }

    let t = 0;

    const draw = () => {
      t += 0.008;
      // Smooth spring lerp toward mouse position
      nx += (targetNx - nx) * 0.065;
      ny += (targetNy - ny) * 0.065;

      ctx.clearRect(0, 0, width, height);

      // Cursor-reactive atmospheric gradient
      const gradCx = width * (0.62 + nx * 0.14);
      const gradCy = height * (0.38 + ny * 0.12);
      const bgGrad = ctx.createRadialGradient(
        gradCx,
        gradCy,
        30,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.92
      );
      bgGrad.addColorStop(0, 'rgba(14, 116, 144, 0.26)');
      bgGrad.addColorStop(0.45, 'rgba(15, 23, 42, 0.34)');
      bgGrad.addColorStop(1, 'rgba(3, 7, 18, 0.72)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle cursor tracking spotlight aura
      const spot = ctx.createRadialGradient(pointerPxX, pointerPxY, 0, pointerPxX, pointerPxY, 260);
      spot.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
      spot.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);

      // 1. Cursor-reactive 3D Perspective Terrain Mesh
      const horizonY = height * (0.58 + ny * 0.07);
      const camOffsetX = nx * 240;
      const fov = 440;
      const gridRows = 16;
      const gridCols = 26;
      const zOffset = (t * 65) % 60;

      ctx.lineWidth = 1;
      for (let r = 1; r <= gridRows; r++) {
        const z = r * 60 - zOffset;
        if (z <= 10) continue;
        const alpha = Math.max(0, Math.min(0.4, (1 - r / gridRows) * 0.42));
        ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`;
        ctx.beginPath();
        for (let c = -gridCols / 2; c <= gridCols / 2; c++) {
          const worldX = c * 110 - camOffsetX;
          const waveY = Math.sin(c * 0.45 + t * 1.4 + nx * 1.5) * 18 + Math.cos(r * 0.5 - t + ny) * 12;
          const worldY = 210 + waveY - ny * 45;
          const scale = fov / z;
          const sx = width * 0.5 + worldX * scale;
          const sy = horizonY + worldY * scale;
          if (c === -gridCols / 2) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      for (let c = -gridCols / 2; c <= gridCols / 2; c++) {
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.16)';
        ctx.beginPath();
        let started = false;
        for (let r = 1; r <= gridRows; r++) {
          const z = r * 60 - zOffset;
          if (z <= 10) continue;
          const worldX = c * 110 - camOffsetX;
          const waveY = Math.sin(c * 0.45 + t * 1.4 + nx * 1.5) * 18 + Math.cos(r * 0.5 - t + ny) * 12;
          const worldY = 210 + waveY - ny * 45;
          const scale = fov / z;
          const sx = width * 0.5 + worldX * scale;
          const sy = horizonY + worldY * scale;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        }
        ctx.stroke();
      }

      // 2. Cursor-reactive 3D Wireframe Globe + Orbital Rings
      const globeCx = width * (0.76 - nx * 0.06);
      const globeCy = height * (0.37 - ny * 0.05);
      const globeRadius = Math.min(width, height) * 0.25;
      const rotY = t * 0.45 + nx * 1.15;
      const rotX = 0.28 + ny * 0.55;

      const projectSphere = (px: number, py: number, pz: number) => {
        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);
        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;

        const cosX = Math.cos(rotX);
        const sinX = Math.sin(rotX);
        const y2 = py * cosX - z1 * sinX;
        const z2 = z1 * cosX + py * sinX;

        const persp = 3.2 / (3.2 - z2);
        return {
          sx: globeCx + x1 * globeRadius * persp,
          sy: globeCy + y2 * globeRadius * persp,
          z: z2,
          persp,
        };
      };

      const glow = ctx.createRadialGradient(globeCx, globeCy, globeRadius * 0.2, globeCx, globeCy, globeRadius * 1.6);
      glow.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
      glow.addColorStop(0.6, 'rgba(59, 130, 246, 0.1)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(globeCx, globeCy, globeRadius * 1.6, 0, Math.PI * 2);
      ctx.fill();

      for (let lat = -60; lat <= 60; lat += 30) {
        const rad = (lat * Math.PI) / 180;
        const y = Math.sin(rad);
        const r = Math.cos(rad);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.18) {
          const p = projectSphere(Math.cos(a) * r, y, Math.sin(a) * r);
          if (a === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        }
        ctx.stroke();
      }

      // Orbital rings
      for (const tilt of [0.22, -0.34]) {
        ctx.strokeStyle = tilt > 0 ? 'rgba(34, 211, 238, 0.34)' : 'rgba(168, 85, 247, 0.26)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.12) {
          const ox = Math.cos(a) * 1.32;
          const oz = Math.sin(a) * 1.32;
          const oy = Math.sin(a + t) * tilt;
          const p = projectSphere(ox, oy, oz);
          if (a === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        }
        ctx.stroke();
      }

      for (const pt of spherePoints) {
        const p = projectSphere(pt.x, pt.y, pt.z);
        if (p.z < -0.15) continue;
        const alpha = Math.max(0.18, (p.z + 1) * 0.48);
        ctx.fillStyle = pt.highlight
          ? `rgba(244, 63, 94, ${alpha})`
          : `rgba(56, 189, 248, ${alpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, pt.highlight ? 3.0 * p.persp : 1.6 * p.persp, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Multi-depth 3D Particles + Pointer Constellation Lines
      const projectedParticles: Array<{ sx: number; sy: number; alpha: number }> = [];
      for (const part of particles) {
        part.z -= part.speed;
        if (part.z <= 20) {
          part.z = 950;
          part.x = (Math.random() - 0.5) * 2000;
          part.y = (Math.random() - 0.5) * 1100;
        }
        const scale = 360 / part.z;
        const sx = width * 0.5 + (part.x - nx * 280) * scale;
        const sy = height * 0.5 + (part.y - ny * 190) * scale;
        const alpha = Math.min(0.68, (1 - part.z / 980) * 0.78);
        projectedParticles.push({ sx, sy, alpha });
        ctx.fillStyle = `rgba(125, 211, 252, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.9, 2.4 * scale), 0, Math.PI * 2);
        ctx.fill();
      }

      // Connect nearby particles to cursor for responsive 3D network feel
      ctx.lineWidth = 0.8;
      for (const p of projectedParticles) {
        const dx = p.sx - pointerPxX;
        const dy = p.sy - pointerPxY;
        const dist = Math.hypot(dx, dy);
        if (dist < 170) {
          ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - dist / 170) * 0.35})`;
          ctx.beginPath();
          ctx.moveTo(pointerPxX, pointerPxY);
          ctx.lineTo(p.sx, p.sy);
          ctx.stroke();
        }
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
};
