'use client';

import {useEffect, useRef} from 'react';

const names = ['Checkout', 'Payment API', 'Gateway', 'Webhook', 'Order DB'];
const positions = [[-3.25, -1.6], [-1.55, -0.45], [0.2, 0.7], [1.95, -0.45], [3.55, 0.65]];
type Point = [number, number, number];

export function Infrastructure({phase}: {phase: number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, elapsed = 0, visible = true, last = 0;
    const pointer = {x: 0, y: 0};
    const current = {yaw: -0.12, pitch: 0.64};
    const track = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || reduce.matches) return;
      const b = el.getBoundingClientRect();
      pointer.x = (e.clientX - b.x) / b.width - .5;
      pointer.y = (e.clientY - b.y) / b.height - .5;
    };
    const reset = () => { pointer.x = 0; pointer.y = 0; };
    function draw(now: number) {
      if (!el || !ctx) return;
      if (visible) elapsed += Math.min(32, last ? now - last : 0);
      last = now;
      const box = el.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = box.width, h = box.height;
      if (el.width !== Math.round(w*dpr) || el.height !== Math.round(h*dpr)) {
        el.width = Math.round(w*dpr); el.height = Math.round(h*dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const scale = Math.min(w/10.8, h/5.7);
      const targetYaw = [-.16, -.28, -.04][phase] + pointer.x*.20;
      const targetPitch = [.66, .58, .72][phase] + pointer.y*.12;
      current.yaw += (targetYaw-current.yaw) * (reduce.matches ? 1 : .075);
      current.pitch += (targetPitch-current.pitch) * (reduce.matches ? 1 : .075);
      const cy = Math.cos(current.yaw), sy = Math.sin(current.yaw);
      const cp = Math.cos(current.pitch), sp = Math.sin(current.pitch);
      const project = ([x,y,z]: Point) => {
        const rx = x*cy-z*sy, rz = x*sy+z*cy;
        const depth = 11+(rz*cp+y*sp);
        return [w*.5+rx*scale*11/depth, h*.53+(rz*sp-y*cp)*scale*11/depth];
      };
      const path = (pts: Point[], stroke: string, width=1, fill?: string) => {
        ctx.beginPath();
        pts.forEach((point,i) => {
          const [x,y] = project(point);
          if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y);
        });
        if (fill) { ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); }
        ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke();
      };
      for (let i=-6;i<=6;i++) path([[i,-.23,-4],[i,-.23,4]], '#202422');
      for (let i=-4;i<=4;i++) path([[-6,-.23,i],[6,-.23,i]], '#202422');
      positions.slice(0,-1).forEach(([x,z],i) => {
        const [ex,ez] = positions[i+1];
        const route: Point[] = [[x,0,z],[(x+ex)/2,0,z],[(x+ex)/2,0,ez],[ex,0,ez]];
        path(route, '#392c23', 5);
        path(route, i === 3 && phase > 0 ? '#a9522b' : '#965c36', 1.25);
        if (!reduce.matches && (phase === 0 || i < 3 || phase === 2)) {
          const t = ((elapsed/1200 + i*.31) % 1)*3;
          const [a,b] = [route[Math.floor(t)],route[Math.floor(t)+1]];
          const [px,py] = project([a[0] + (b[0]-a[0])*(t%1), .015, a[2] + (b[2]-a[2])*(t%1)]);
          ctx.fillStyle = i === 3 && phase > 0 ? '#ffad75' : '#f2c7a0';
          ctx.fillRect(px-1.6,py-1.6,3.2,3.2);
        }
      });
      positions.forEach(([x,z],i) => {
        const fault = i === 4 && phase > 0;
        const tilt = i%2 === 0 ? .63 : .84;
        const size = .53, stroke = fault ? '#f18d57' : '#53605a';
        const ring = (r: number, y: number): Point[] => [[x-r,y,z-r],[x+r,y,z-r],[x+r,y,z+r],[x-r,y,z+r]];
        const [a,,c,d] = ring(size,0), [A,B,C,D] = ring(size,tilt);
        path(ring(.75,-.025),fault ? '#b15e34' : '#393d35',1,'#141813');
        path([a,d,D,A],stroke,1,fault ? '#38251d' : '#19201d');
        path([d,c,C,D],stroke,1,fault ? '#4b2c20' : '#222b27');
        path([A,B,C,D],stroke,1,fault ? '#6b3b28' : '#303b34');
        path([[x-.27,tilt+.005,z],[x+.27,tilt+.005,z]],fault?'#ffbe92':'#91a197',1.4);
        path([[x,tilt+.005,z-.27],[x,tilt+.005,z+.27]],fault?'#ffbe92':'#91a197',1.4);
        const [lx,ly] = project([x, -.07,z+.85]);
        ctx.fillStyle = fault ? '#ffb38b' : '#c1c8c3';
        ctx.font = (w < 440 ? '9' : '11') + 'px monospace';
        ctx.textAlign='center'; ctx.fillText(names[i],lx,ly+14);
      });
      if (visible && !reduce.matches) frame = requestAnimationFrame(draw);
    }
    const repaint = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; repaint(); });
    observer.observe(el);
    const resize = new ResizeObserver(repaint);
    resize.observe(el);
    el.addEventListener('pointermove',track);
    el.addEventListener('pointerleave',reset);
    reduce.addEventListener('change',repaint);
    repaint();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect();
      el.removeEventListener('pointermove',track); el.removeEventListener('pointerleave',reset);
      reduce.removeEventListener('change',repaint);
    };
  }, [phase]);
  return <canvas ref={canvas} className="infra-canvas" role="img"
    aria-label={phase === 0 ? '3D payment path from checkout through gateway and webhook to order database' : '3D payment path with a failure isolated to the order database'}/>;
}
