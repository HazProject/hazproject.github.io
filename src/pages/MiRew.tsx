import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './mirew.css';

type RearMode = 'clock' | 'music' | 'ai' | 'charge' | 'game' | 'portal';

const ACCENTS = [
  { id: 'signal', name: 'Signal', hex: '#FF5A26' },
  { id: 'cobalt', name: 'Cobalt', hex: '#3B82F6' },
  { id: 'mint', name: 'Mint', hex: '#10B981' },
  { id: 'mono', name: 'Mono', hex: '#F5F5F7' },
];

const MODES: { id: RearMode; label: string; icon: string }[] = [
  { id: 'clock', label: 'Dot Matrix', icon: '◐' },
  { id: 'music', label: 'Music EQ', icon: '♫' },
  { id: 'ai', label: 'AI Replies', icon: '✦' },
  { id: 'charge', label: 'HyperCharge', icon: '⚡' },
  { id: 'game', label: 'Brain Trick', icon: '🧠' },
  { id: 'portal', label: 'App Portal', icon: '⊞' },
];

/** Compute real astronomical lunar phase (0.0 New -> 0.5 Full -> 1.0 New) */
function currentLunarPhase(): number {
  const days = (Date.now() - 947182440000) / 86400000;
  const synodic = 29.53058867;
  return (((days % synodic) + synodic) % synodic) / synodic;
}

function drawTwinkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  phase: number,
  scale = 1,
) {
  const s = 0.5 + 0.5 * Math.sin(phase);
  const flare = s * s;
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * flare;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, (1.4 + 1.6 * flare) * scale, 0, Math.PI * 2);
  ctx.fill();
  if (flare > 0.22) {
    const arm = (4.2 + 4.0 * flare) * scale;
    const armR = (1.0 + 0.85 * flare) * scale;
    ctx.globalAlpha = 0.2 + 0.65 * flare;
    for (const [dx, dy] of [[-arm, 0], [arm, 0], [0, -arm], [0, arm]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, armR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export default function MiRew() {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<RearMode>('clock');
  const [accent, setAccent] = useState(ACCENTS[0].hex);
  const [finish, setFinish] = useState<'lilac' | 'obsidian'>('lilac');
  const [isDayPreview, setIsDayPreview] = useState<boolean>(() => {
    const h = new Date().getHours();
    return h >= 6 && h <= 18;
  });

  // 3D interactive mouse tilt on Xiaomi 17 Pro chassis
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = phoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const rotY = (nx - 0.5) * 18;
    const rotX = (0.5 - ny) * 14;
    el.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
    el.style.setProperty('--sx', `${(nx * 100).toFixed(1)}%`);
    el.style.setProperty('--sy', `${(ny * 100).toFixed(1)}%`);
  };

  const handleMouseLeave = () => {
    const el = phoneRef.current;
    if (!el) return;
    el.style.transform = 'rotateX(0deg) rotateY(0deg)';
  };

  // Live 60fps HTML5 Canvas renderer mimicking MiRew's real 904x572 OLED rear display
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 904;
    const H = 572;
    canvas.width = W;
    canvas.height = H;

    let raf = 0;
    const startMs = performance.now();

    const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    };

    const render = (now: number) => {
      const t = (now - startMs) / 1000;
      const date = new Date();
      const hh = String(date.getHours()).padStart(2, '0');
      const mm = String(date.getMinutes()).padStart(2, '0');
      const ss = String(date.getSeconds()).padStart(2, '0');

      // Pure OLED black ground
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);

      const left = 340;
      const cx = (left + W) / 2;

      if (mode === 'clock') {
        // Top battery
        ctx.fillStyle = '#D4D4DC';
        ctx.font = '600 22px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('84% ▮', cx, 58);

        // Top-right unified Bell + Badge
        const bx = W - 54;
        const by = 54;
        ctx.fillStyle = '#121218';
        ctx.beginPath(); ctx.arc(bx, by, 25, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = accent; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, 25, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#F5F5F7';
        ctx.font = '20px sans-serif';
        ctx.fillText('🔔', bx, by + 7);
        // Unread count badge top-left of bell
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(bx - 20, by - 16, 12.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000000';
        ctx.font = '700 15px sans-serif';
        ctx.fillText('2', bx - 20, by - 10.5);

        // Dot Matrix halo
        const mCy = 216;
        const outerR = 122;
        const innerR = 66;
        const spacing = 14;
        const cols = Math.floor(outerR / spacing);
        for (let gx = -cols; gx <= cols; gx++) {
          for (let gy = -cols; gy <= cols; gy++) {
            const dx = gx * spacing;
            const dy = gy * spacing;
            const dist = Math.hypot(dx, dy);
            if (dist > outerR || dist < innerR) continue;
            const frac = 1 - Math.max(0, Math.min(1, (dist - innerR) / (outerR - innerR)));
            const fadeIn = Math.max(0, Math.min(1, (dist - innerR) / 22));
            const alpha = frac * fadeIn * 0.82;
            ctx.fillStyle = `rgba(245,245,247,${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(cx + dx, mCy + dy, 1.4 + 2.0 * frac * fadeIn, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Stacked Hours / Minutes
        ctx.textAlign = 'center';
        ctx.font = '700 66px ui-monospace, monospace';
        ctx.fillStyle = '#F5F5F7';
        ctx.fillText(hh, cx, mCy - 6);
        ctx.fillStyle = accent;
        ctx.fillText(mm, cx, mCy + 52);

        // Seconds pill
        const sx = cx + outerR + 40;
        ctx.fillStyle = '#141418';
        drawRoundRect(sx - 26, mCy - 18, 52, 36, 9); ctx.fill();
        ctx.strokeStyle = '#2B2B33'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#D4D4DC';
        ctx.font = '600 22px ui-monospace, monospace';
        ctx.fillText(ss, sx, mCy + 8);

        // Day Sun (top-left) vs Night Real Lunar Phase Moon (top-right)
        if (isDayPreview) {
          const sunX = cx - 126;
          const sunY = mCy - 84;
          const breathe = 0.72 + 0.28 * Math.sin(t * 2.8);
          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.16 * breathe;
          ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#FFB830';
          ctx.beginPath(); ctx.arc(sunX, sunY, 4.4, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 8; i++) {
            const ang = i * (Math.PI / 4) + t * 0.38;
            const wave = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 4.4 + i * 1.15));
            const r1 = 15 + wave * 2;
            const r2 = 22.5 + wave * 4.5;
            ctx.fillStyle = accent;
            ctx.globalAlpha = 0.5 + 0.5 * wave;
            ctx.beginPath(); ctx.arc(sunX + Math.cos(ang) * r1, sunY + Math.sin(ang) * r1, 2.3 + 0.7 * wave, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = wave > 0.75 ? '#FFF6D6' : '#FFB830';
            ctx.beginPath(); ctx.arc(sunX + Math.cos(ang) * r2, sunY + Math.sin(ang) * r2, 1.5 + 1.3 * wave, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          drawTwinkle(ctx, sunX - 28, sunY - 22, '#FFF6D6', t * 3.8 + 0.4, 0.85);
          drawTwinkle(ctx, sunX + 26, sunY - 22, accent, t * 3.2 + 2.1, 0.75);
        } else {
          const moonX = cx + 126;
          const moonY = mCy - 84;
          const phase = currentLunarPhase();
          const sunAngle = phase * Math.PI * 2;
          const lsx = -Math.sin(sunAngle);
          const lsz = -Math.cos(sunAngle);
          const breathe = 0.78 + 0.22 * Math.sin(t * 2.1);
          ctx.fillStyle = 'rgba(232,241,255,0.12)';
          ctx.beginPath(); ctx.arc(moonX, moonY, 24, 0, Math.PI * 2); ctx.fill();
          let idx = 0;
          for (let gx = -3; gx <= 3; gx++) {
            for (let gy = -3; gy <= 3; gy++) {
              if (gx * gx + gy * gy > 3.25 * 3.25) continue;
              idx++;
              const nx = gx / 3.25;
              const ny = gy / 3.25;
              const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
              const lit = nx * lsx + nz * lsz;
              const px = moonX + gx * 6;
              const py = moonY + gy * 6;
              if (lit > -0.06) {
                const sh = 0.72 + 0.28 * Math.sin(t * 2.9 + idx * 0.45);
                ctx.fillStyle = `rgba(232,241,255,${(0.65 + 0.35 * sh) * breathe})`;
                ctx.beginPath(); ctx.arc(px, py, 2.0 + 0.6 * sh, 0, Math.PI * 2); ctx.fill();
              } else {
                ctx.fillStyle = 'rgba(232,241,255,0.16)';
                ctx.beginPath(); ctx.arc(px, py, 1.4, 0, Math.PI * 2); ctx.fill();
              }
            }
          }
          drawTwinkle(ctx, moonX + 26, moonY - 18, '#FFFFFF', t * 3.6 + 0.2, 1.05);
          drawTwinkle(ctx, moonX + 24, moonY + 16, accent, t * 4.2 + 1.9, 0.85);
          drawTwinkle(ctx, moonX - 26, moonY - 20, '#E8F1FF', t * 3.1 + 3.4, 0.8);
        }

        // Date & Weather
        const dayStr = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
        ctx.fillStyle = '#E4E4EC';
        ctx.font = '500 22px ui-monospace, monospace';
        ctx.fillText(dayStr, cx, 384);
        ctx.fillStyle = '#A1A1AA';
        ctx.font = '500 21px ui-monospace, monospace';
        ctx.fillText('☁ 26° · Clear Night', cx, 420);

        // Peeking vinyl disc + symmetrical Camera (left) & Game (right)
        ctx.fillStyle = '#111116';
        ctx.beginPath(); ctx.arc(cx, H + 84, 170, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.stroke();

        const rowCy = H - 54;
        const closeCx = W - 62;
        const camCx = cx - (closeCx - cx);
        for (const [bx0, icon] of [[camCx, '📷'], [closeCx, '🎮']] as [number, string][]) {
          ctx.fillStyle = '#121218';
          ctx.beginPath(); ctx.arc(bx0, rowCy, 25, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#2D2D38'; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.fillStyle = '#F5F5F7';
          ctx.font = '19px sans-serif';
          ctx.fillText(icon, bx0, rowCy + 7);
        }
      } else if (mode === 'music') {
        // Spectrum EQ + curved lyrics arc + glowing accent
        const mCy = 225;
        const bars = 13;
        const w = 240;
        const gap = 8;
        const barW = (w - gap * (bars - 1)) / bars;
        const startX = cx - w / 2;
        for (let i = 0; i < bars; i++) {
          const x0 = startX + i * (barW + gap);
          const norm = ((x0 + barW / 2 - cx) / 138);
          const cap = Math.sqrt(Math.max(0.1, 1 - norm * norm));
          const lvl = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (4.2 + (i % 4) * 1.1) + i * 0.75));
          const bh = Math.max(14, 210 * cap * lvl);
          ctx.fillStyle = i % 3 === 0 ? accent : '#F5F5F7';
          drawRoundRect(x0, mCy - bh / 2, barW, bh, barW / 2);
          ctx.fill();
        }
        // Synced lyrics label above
        ctx.fillStyle = 'rgba(245,245,247,0.82)';
        ctx.font = '600 18px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('♪  i\'ll wait for your love  ♪', cx, 66);
        // Track info & transport
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 28px ui-monospace, monospace';
        ctx.fillText('we can\'t be friends', cx, 434);
        ctx.fillStyle = '#9898A6';
        ctx.font = '500 20px ui-monospace, monospace';
        ctx.fillText('Ariana Grande', cx, 466);
        ctx.fillStyle = '#F5F5F7';
        ctx.font = '700 32px sans-serif';
        ctx.fillText('⏮    ❚❚    ⏭', cx, 526);
      } else if (mode === 'ai') {
        // 2s blazing neon edge glow pulse!
        const glowPulse = 0.5 + 0.5 * Math.sin(t * 3.1);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 14;
        ctx.globalAlpha = 0.45 + 0.55 * glowPulse;
        drawRoundRect(7, 7, W - 14, H - 14, 52);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Top bar
        const rL = left + 18;
        const rR = W - 26;
        ctx.fillStyle = '#141418';
        drawRoundRect(rL, 28, 102, 54, 14); ctx.fill();
        ctx.strokeStyle = '#2B2B33'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#F5F5F7'; ctx.font = '600 19px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText('← Back', rL + 51, 62);

        ctx.fillStyle = '#141418';
        drawRoundRect(rR - 196, 28, 54, 54, 14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#F5F5F7'; ctx.font = '24px sans-serif';
        ctx.fillText('↻', rR - 169, 64);

        ctx.fillStyle = accent;
        drawRoundRect(rR - 134, 28, 134, 54, 14); ctx.fill();
        ctx.fillStyle = '#000000'; ctx.font = '700 18px ui-monospace, monospace';
        ctx.fillText('Casual', rR - 67, 61);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#F5F5F7'; ctx.font = '700 19px ui-monospace, monospace';
        ctx.fillText('WhatsApp · ✦ GEMINI', rL + 114, 50);
        ctx.fillStyle = '#8E8E98'; ctx.font = '500 16px ui-monospace, monospace';
        ctx.fillText('Jom makan tonight? Where?', rL + 114, 75);

        // 2x3 AI Smart Reply grid
        const replies = [
          'Onz! Where we going?',
          'Jom! What time?',
          'Sounds good, count me in!',
          'Give me 15 mins first',
          'Already hungry tbh haha',
          'Let\'s decide on the way!',
        ];
        const gTop = 108;
        const gap = 14;
        const cW = (rR - rL - gap) / 2;
        const cH = (534 - gTop - gap * 2) / 3;
        const hiIdx = Math.floor(t * 0.9) % 6;
        replies.forEach((txt, i) => {
          const col = i % 2;
          const row = Math.floor(i / 2);
          const x0 = rL + col * (cW + gap);
          const y0 = gTop + row * (cH + gap);
          ctx.fillStyle = i === hiIdx ? '#191922' : '#101015';
          drawRoundRect(x0, y0, cW, cH, 18); ctx.fill();
          ctx.strokeStyle = i === hiIdx ? accent : '#24242E';
          ctx.lineWidth = i === hiIdx ? 2.4 : 1.6;
          ctx.stroke();
          ctx.fillStyle = '#F5F5F7';
          ctx.font = '500 18px ui-monospace, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(txt, x0 + 16, y0 + cH / 2 + 6);
        });
      } else if (mode === 'charge') {
        // HyperCharge Core live preview!
        const cCy = 266;
        const pulse = 0.85 + 0.15 * Math.sin(t * 6.5);
        ctx.fillStyle = `rgba(245,158,11,${0.12 * pulse})`;
        ctx.beginPath(); ctx.arc(cx, cCy, 172, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(245,158,11,${0.18 * pulse})`;
        ctx.beginPath(); ctx.arc(cx, cCy, 130, 0, Math.PI * 2); ctx.fill();

        // Triple spinning energy orbits
        for (let ring = 0; ring < 3; ring++) {
          const r = 118 + ring * 21;
          const speed = (ring % 2 === 0 ? 2.4 : -1.8) + ring * 0.4;
          const start = t * speed + ring * 2.1;
          const sweep = 1.45 + ring * 0.45;
          ctx.strokeStyle = ring === 0 ? '#FDE047' : '#F59E0B';
          ctx.globalAlpha = 0.9 - ring * 0.22;
          ctx.lineWidth = 6 - ring * 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(cx, cCy, r, start, start + sweep); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cCy, r, start + Math.PI, start + Math.PI + sweep * 0.65); ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Inward rushing plasma sparks
        for (let i = 0; i < 16; i++) {
          const ang = i * (Math.PI * 2 / 16) + t * 1.2;
          const p = (t * 0.85 + i * 0.19) % 1;
          const dist = 205 * (1 - p) + 108 * p;
          ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#F59E0B';
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * dist, cCy + Math.sin(ang) * dist, 2.5 + (1 - p) * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Inner OLED core & progress ring
        ctx.fillStyle = '#09090D';
        ctx.beginPath(); ctx.arc(cx, cCy, 102, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(cx, cCy, 98, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#FDE047';
        ctx.beginPath(); ctx.arc(cx, cCy, 98, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.84); ctx.stroke();

        // Bolt + live decimal readout
        ctx.fillStyle = '#FDE047';
        ctx.font = '700 32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡', cx, cCy - 34);
        const dec = Math.floor((t * 17) % 100).toString().padStart(2, '0');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 44px ui-monospace, monospace';
        ctx.fillText(`84.${dec}%`, cx, cCy + 24);

        // Tier pill
        ctx.fillStyle = 'rgba(245,158,11,0.18)';
        drawRoundRect(cx - 146, 466, 292, 46, 23); ctx.fill();
        ctx.strokeStyle = 'rgba(245,158,11,0.7)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.font = '700 18px ui-monospace, monospace';
        ctx.fillText('HYPERCHARGE · 100W', cx, 495);
      } else if (mode === 'game') {
        // Brain Trick (Crazy Mind) interactive puzzle preview!
        const rL = left + 16;
        const rR = W - 22;
        const hudY = 66;
        // Top HUD pills
        ctx.fillStyle = '#14161F';
        drawRoundRect(rL, hudY, 152, 44, 22); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.font = '700 18px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText('‹  01/20  ›', rL + 76, hudY + 28);

        ctx.fillStyle = '#2A1215';
        drawRoundRect(rR - 98, hudY, 98, 44, 22); ctx.fill();
        ctx.strokeStyle = '#F43F5E'; ctx.stroke();
        ctx.fillStyle = '#FCA5A5';
        ctx.fillText('✕ EXIT', rR - 49, hudY + 28);

        ctx.fillStyle = '#181A24';
        drawRoundRect(rR - 154, hudY, 46, 44, 22); ctx.fill();
        ctx.strokeStyle = '#334155'; ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.fillText('💡', rR - 131, hudY + 29);

        // Prompt
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 24px sans-serif';
        ctx.fillText('Wake up the sleepy owl!', cx, 148);

        // Animated night/day transition stage
        const dragP = 0.5 + 0.5 * Math.sin(t * 1.4);
        const isNight = dragP > 0.72;
        ctx.fillStyle = isNight ? '#060812' : '#172554';
        drawRoundRect(rL, 170, rR - rL, 304, 28); ctx.fill();
        ctx.strokeStyle = isNight ? '#34D399' : 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2; ctx.stroke();

        // Cloud & sliding Sun
        const sunX = (rL + 115) + dragP * 265;
        const cloudX = rR - 125;
        ctx.fillStyle = '#78350F';
        ctx.beginPath(); ctx.arc(sunX, 248, 42, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FBBF24'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.font = '40px sans-serif';
        ctx.fillText('☀️', sunX, 262);

        ctx.fillStyle = '#1E293B';
        ctx.beginPath(); ctx.arc(cloudX, 248, 44, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#64748B'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillText('☁️', cloudX, 262);

        // Owl waking up when sun hides behind cloud!
        ctx.fillStyle = '#1E293B';
        ctx.beginPath(); ctx.arc(cx, 372, 50, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isNight ? '#34D399' : '#334155'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.font = '46px sans-serif';
        ctx.fillText(isNight ? '🦉' : '😴', cx, 388);
        ctx.fillStyle = isNight ? '#34D399' : '#94A3B8';
        ctx.font = '700 15px ui-monospace, monospace';
        ctx.fillText(isNight ? '✓ AWAKE!' : 'DRAG SUN → CLOUD', cx, 446);
      } else {
        // App Portal & Control Centre tiles
        ctx.fillStyle = '#F5F5F7';
        ctx.font = '700 22px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('APP PORTAL · CONTROL', left + 26, 56);

        const tiles = [
          { name: 'YouTube', sub: '250 DPI', active: true },
          { name: 'Spotify', sub: 'Auto-Open', active: false },
          { name: 'WhatsApp', sub: 'AI Reply', active: false },
          { name: 'Wi-Fi', sub: 'Connected', active: true },
          { name: 'Bluetooth', sub: 'AirPods', active: true },
          { name: 'Flashlight', sub: 'Off', active: false },
        ];
        const gap = 16;
        const cW = (W - left - 52 - gap) / 2;
        const cH = 128;
        tiles.forEach((tile, i) => {
          const col = i % 2;
          const row = Math.floor(i / 2);
          const x0 = left + 26 + col * (cW + gap);
          const y0 = 92 + row * (cH + gap);
          ctx.fillStyle = tile.active ? '#161620' : '#0E0E14';
          drawRoundRect(x0, y0, cW, cH, 20); ctx.fill();
          ctx.strokeStyle = tile.active ? accent : '#262632';
          ctx.lineWidth = tile.active ? 2.2 : 1.5;
          ctx.stroke();
          ctx.fillStyle = tile.active ? accent : '#F5F5F7';
          ctx.font = '700 22px ui-monospace, monospace';
          ctx.fillText(tile.name, x0 + 20, y0 + 54);
          ctx.fillStyle = '#8E8E98';
          ctx.font = '500 17px ui-monospace, monospace';
          ctx.fillText(tile.sub, x0 + 20, y0 + 88);
        });
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [mode, accent, isDayPreview]);

  return (
    <div
      className="mirew-page"
      style={{
        ['--mr-accent' as string]: accent,
        ['--mr-accent-soft' as string]: `${accent}24`,
        ['--mr-accent-glow' as string]: `${accent}70`,
      }}
    >
      {/* Top Bar */}
      <nav className="mr-nav">
        <button className="mr-back" onClick={() => navigate('/')}>
          ← Back to Projects
        </button>
        <div className="mr-nav-right">
          <span className="mr-pill-tag"><strong>v1.0.0-beta.55</strong></span>
          <span className="mr-pill-tag"><strong>Xiaomi 17 Pro</strong> · Rear OLED</span>
          <span className="mr-pill-tag">Shizuku · No Root</span>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="mr-hero">
        <div>
          <div className="mr-eyebrow">
            <span className="mr-live-dot" />
            Rear Display OS Companion
          </div>
          <h1 className="mr-title">
            MiRew<span>.</span>
          </h1>
          <p className="mr-subtitle">
            Turn the Xiaomi 17 Pro rear OLED into a silky 60fps matte industrial hardware
            instrument. Live celestial dot-matrix clocks, camera lens Battery &amp; Volume rings,
            14 edge light effects including App Icon Orbits & Saturn Notification Orbits, 10 OLED background
            animations, 8 smart charging modes, synced music &amp; YouTube controls, AI Smart
            Replies, and 100-level Brain Trick puzzles — zero root required.
          </p>

          {/* Interactive Live Theme & Hardware Finish Switcher */}
          <div className="mr-customizer">
            <div className="mr-ctrl-group">
              <span className="mr-ctrl-label">Accent</span>
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  title={a.name}
                  className={`mr-swatch ${accent === a.hex ? 'active' : ''}`}
                  style={{ background: a.hex }}
                  onClick={() => setAccent(a.hex)}
                />
              ))}
            </div>
            <div className="mr-ctrl-group">
              <span className="mr-ctrl-label">Chassis</span>
              <button
                className={`mr-finish-btn ${finish === 'lilac' ? 'active' : ''}`}
                onClick={() => setFinish('lilac')}
              >
                Lilac
              </button>
              <button
                className={`mr-finish-btn ${finish === 'obsidian' ? 'active' : ''}`}
                onClick={() => setFinish('obsidian')}
              >
                Obsidian
              </button>
            </div>
          </div>

          <div className="mr-cta-row">
            <a className="mr-btn-primary" href="/MiRew.apk" download="MiRew.apk">
              ↓ Download v1.0.0-beta.55
            </a>
            <button
              className="mr-btn-secondary"
              onClick={() => document.getElementById('mr-setup')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Setup Guide →
            </button>
          </div>

          <div className="mr-meta-strip">
            <span>● v1.0.0-beta.55 (Beta)</span>
            <span>● 60fps LTPO &amp; In-App OTA</span>
            <span>● 14 Edge Lights + App Icon Orbits</span>
            <span>● 100-Level Brain Trick</span>
          </div>
        </div>

        {/* Interactive 3D Xiaomi 17 Pro Hardware Mockup */}
        <div
          className="mr-stage"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <div ref={phoneRef} className={`mr-phone-wrap ${finish}`}>
            <div className="mr-phone-body">
              <div className="mr-phone-sheen" />

              {/* Rear Visor + Live OLED Canvas + Leica Dual Optics */}
              <div className="mr-visor">
                <canvas ref={canvasRef} className="mr-oled-canvas" />
                <div className="mr-lenses">
                  <div className="mr-lens"><div className="mr-lens-ring" /></div>
                  <div className="mr-lens"><div className="mr-lens-ring" /></div>
                </div>
              </div>

              {/* Lower Leica Module */}
              <div className="mr-leica-row">
                <div className="mr-laser-pill" />
                <div className="mr-flash-dot" />
                <div className="mr-leica-text">
                  <span className="mr-leica-brand">LEICA</span>
                  <span className="mr-leica-sub">VARIO-SUMMILUX 1:1.67–3.0/17–115 ASPH</span>
                </div>
              </div>

              <div className="mr-xiaomi-mark">XIAOMI</div>
            </div>
          </div>

          {/* Interactive Rear Screen Mode Switcher */}
          <div className="mr-mode-bar">
            {MODES.map((m) => (
              <button
                key={m.id}
                className={`mr-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => setMode(m.id)}
              >
                <span>{m.icon}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {mode === 'clock' && (
            <button
              className="mr-day-toggle"
              onClick={() => setIsDayPreview((v) => !v)}
            >
              {isDayPreview ? '☀ Previewing Day Sun · Switch to Night Moon' : '☾ Previewing Live Lunar Phase · Switch to Day Sun'}
            </button>
          )}
        </div>
      </section>

      {/* BENTO FEATURES */}
      <section className="mr-section">
        <div className="mr-sec-head">
          <div className="mr-sec-kicker">Engineered for OLED</div>
          <h2 className="mr-sec-title">Every pixel works for the back of your phone.</h2>
          <p className="mr-sec-desc">
            True #000000 OLED black, zero liquid-glass bloat, hardware-aligned iconography, and
            full landscape normalization built specifically for Xiaomi 17 Pro rear displays.
          </p>
        </div>

        <div className="mr-bento">
          <div className="mr-card wide">
            <div className="mr-card-icon">✦</div>
            <h3>AI Smart Replies &amp; 14 OLED Edge Light Effects</h3>
            <p>
              Tap or swipe down on any incoming WhatsApp, Telegram, or Instagram banner — or tap the
              unified Notification Bell badge — to send contextual AI replies across 3 crisp tones
              (Casual, Polite, Short) with free keyless AI or 0.4s Gemini 2.5 Flash. Pair with
              14 edge light styles — including <strong>App Icon Orbits</strong> (real orbiting app
              icons with live unread count badges!) and <strong>Notification Orbits</strong> (one
              glowing planet comet per app with a spinning Saturn-style asteroid ring for multiple
              unread messages!) — plus <strong>While Unread</strong>
              persistent lighting even with AOD off.
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">App Icon Orbits</span>
              <span className="mr-chip">14 Edge Lights</span>
              <span className="mr-chip">While Unread Mode</span>
              <span className="mr-chip">Gemini 2.5 Flash</span>
              <span className="mr-chip">3 Crisp Tones</span>
            </div>
          </div>

          <div className="mr-card">
            <div className="mr-card-icon">◐</div>
            <h3>6 Clocks, Live Moon &amp; Camera Lens Rings</h3>
            <p>
              Dot Matrix features a sparkling Day Sun on the left and real-time astronomical Moon
              phase on the right, framed by live hardware camera rings (Battery in your accent
              colour on the top lens + Volume in white on the bottom lens) with instant tap-to-wake.
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">Camera Lens Rings</span>
              <span className="mr-chip">Real Lunar Math</span>
              <span className="mr-chip">60fps Smooth</span>
            </div>
          </div>

          <div className="mr-card">
            <div className="mr-card-icon">♫</div>
            <h3>Always-Swipeable Music &amp; YouTube Player</h3>
            <p>
              Peeking vinyl disc stays ready on Home so you can swipe up anytime — with multi-session
              YouTube, YouTube Music &amp; Spotify detection, 5 visualizers (Vinyl, Cover, Spectrum
              EQ, Minimal, Cassette), synced lyrics, and edge volume &amp; seek scrubbing.
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">Always Swipeable</span>
              <span className="mr-chip">Multi-Session YouTube</span>
              <span className="mr-chip">5 Visualizers</span>
            </div>
          </div>

          <div className="mr-card">
            <div className="mr-card-icon">⚡</div>
            <h3>8 Smart Charging Animations</h3>
            <p>
              Auto-detects live wattage &amp; charger tier — HyperCharge, Turbo, Wireless, Fast,
              Quick, and USB — with 8 OLED animations including HyperCharge Core, Wireless Induction
              Ripples, Neon Turbo Ring, Dot Matrix LED, Plasma Surge, and Cyber Wave Tank.
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">Live Wattage</span>
              <span className="mr-chip">6 Charger Tiers</span>
              <span className="mr-chip">Live Preview</span>
            </div>
          </div>

          <div className="mr-card">
            <div className="mr-card-icon">✧</div>
            <h3>10 Battery-Friendly OLED Animations</h3>
            <p>
              True-black lightweight 60fps Canvas backgrounds with zero heavy GPU shaders: Starfield
              Warp, Midnight Fireflies, Matrix Rain, Sakura Petals, Aurora Waves, Ember Sparks,
              Constellation, Neon Pulse Grid, Shooting Stars, and Ambient Bokeh — softly glowing even
              in Always-On Display.
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">90% Pure Black</span>
              <span className="mr-chip">AOD Glow Support</span>
            </div>
          </div>

          <div className="mr-card">
            <div className="mr-card-icon">🛗</div>
            <h3>MiRew Arcade — Brain Trick &amp; Last Elevator</h3>
            <p>
              Built-in rear-OLED Arcade Hub featuring <strong>Last Elevator</strong> (100 playable
              levels, <strong>100 unique named ghosts</strong>, and <strong>100 ghost-specific
              exorcism mini-games</strong> — slice ghosts, pop eyes, wipe blood, stamp Ofuda seals,
              hold your breath &amp; more — plus a 100-Ghost Dex!) and <strong>Brain Trick</strong>{' '}
              (100 interactive visual trick-puzzle levels).
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">Last Elevator Horror</span>
              <span className="mr-chip">100-Level Brain Trick</span>
              <span className="mr-chip">Haptics &amp; Audio</span>
            </div>
          </div>

          <div className="mr-card">
            <div className="mr-card-icon">⊞</div>
            <h3>App Portal, Privacy Guard &amp; Control Centre</h3>
            <p>
              Run YouTube, WhatsApp, or any installed app right on the rear screen with calibrated
              250 DPI scaling, working Back gesture, Front-Screen Touch Guard, hidden banner preview
              privacy mode, and optional PIN-free instant access.
            </p>
            <div className="mr-chip-row">
              <span className="mr-chip">Front Touch Guard</span>
              <span className="mr-chip">Privacy Mode</span>
              <span className="mr-chip">4 Tile Styles</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3-STEP SETUP */}
      <section className="mr-section" id="mr-setup">
        <div className="mr-sec-head">
          <div className="mr-sec-kicker">Quick Install</div>
          <h2 className="mr-sec-title">Up and running in under 2 minutes.</h2>
        </div>

        <div className="mr-setup-grid">
          <div className="mr-step">
            <div className="mr-step-num">01 / INSTALL</div>
            <h4>Install MiRew.apk</h4>
            <p>
              Download the latest APK onto your Xiaomi 17 Pro and install it alongside Shizuku from
              the Play Store or GitHub.
            </p>
          </div>
          <div className="mr-step">
            <div className="mr-step-num">02 / SHIZUKU</div>
            <h4>Start Shizuku via Wireless ADB</h4>
            <p>
              Pair Shizuku once using Android Wireless Debugging and grant MiRew permission — no
              root or unlocked bootloader needed.
            </p>
          </div>
          <div className="mr-step">
            <div className="mr-step-num">03 / CUSTOMIZE</div>
            <h4>Pick Your Design & Go</h4>
            <p>
              Choose your accent color, Clock & Music designs, and optional Gemini API key. Flip your
              phone over and enjoy.
            </p>
          </div>
        </div>

        <div className="mr-footer-cta">
          <div>
            <h3>Ready to upgrade your rear screen?</h3>
            <p>v1.0.0-beta.55 · Xiaomi 17 Pro · Matte OLED · In-App Update Alerts · Zero Bloat</p>
          </div>
          <a className="mr-btn-primary" href="/MiRew.apk" download="MiRew.apk">
            ↓ Download v1.0.0-beta.55
          </a>
        </div>

        {/* Credits & Attribution */}
        <div className="mr-credits">
          <div className="mr-credit-col">
            <span className="mr-sec-kicker">Customized By</span>
            <h4>Arisayuki</h4>
            <p>
              Designed and customized MiRew — matte OLED industrial UI, 6 celestial &amp; dot-matrix
              clocks with real lunar phase, 10 OLED ambient backgrounds, 8 smart charging animations,
              5 music visualizers, AI Smart Replies, Brain Trick 100-level visual puzzles, true
              in-app OTA updates, and Xiaomi 17 Pro landscape &amp; App Portal fixes.
            </p>
            <a className="mr-credit-link" href="https://hazproject.github.io" target="_blank" rel="noreferrer">
              hazproject.github.io →
            </a>
          </div>
          <div className="mr-credit-col">
            <span className="mr-sec-kicker">Original Foundation</span>
            <h4>896kb — Magic Rear</h4>
            <p>
              MiRew is built on top of the open-source <strong>Magic Rear</strong> project by{' '}
              <strong>896kb</strong>. Full credit and huge appreciation for pioneering the Shizuku
              rear-display engine, notification relay, and live activities architecture.
            </p>
            <div className="mr-credit-links">
              <a className="mr-credit-link" href="https://rear.896.ro/en/" target="_blank" rel="noreferrer">
                rear.896.ro →
              </a>
              <a className="mr-credit-link" href="https://gitlab.com/896kb/ai-usage-companion" target="_blank" rel="noreferrer">
                GitLab Source →
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
