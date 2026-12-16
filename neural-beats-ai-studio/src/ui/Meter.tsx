import { useEffect, useRef } from 'react';
import type { Transport } from '../audio/transport';

/** Echte Pegel-/Wellenform-Anzeige aus dem Master-Analyser (keine Fake-Animation: ohne Signal bleibt sie flach). */
export function Meter({ transport }: { transport: Transport }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    let raf = 0;
    let peakHold = 0;
    const buf = new Float32Array(1024);
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const a = transport.analyser;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = '#0b0c0f';
      g.fillRect(0, 0, c.width, c.height);
      let peak = 0;
      if (a) {
        a.getFloatTimeDomainData(buf);
        g.strokeStyle = '#00e5ff';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i < buf.length; i++) {
          peak = Math.max(peak, Math.abs(buf[i]));
          const x = (i / (buf.length - 1)) * c.width;
          const y = c.height / 2 - buf[i] * (c.height / 2 - 2);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      peakHold = Math.max(peak, peakHold * 0.94);
      const w = Math.min(1, peakHold) * c.width;
      g.fillStyle = peakHold > 0.97 ? '#ff4d6d' : peakHold > 0.7 ? '#ffd166' : '#06d6a0';
      g.fillRect(0, c.height - 4, w, 4);
      c.dataset.peak = peakHold.toFixed(3);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [transport]);
  return <canvas ref={ref} id="master-meter" width={240} height={44} aria-label="Master-Pegel und Wellenform" />;
}
