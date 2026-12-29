import * as THREE from "three";
export type SignStyle = "stencil" | "marker" | "paper";
const LOOK = {
  stencil: { bg: "#56573f", fg: "#e9e4cf", font: '"Stardos Stencil", Impact, sans-serif' },
  marker: { bg: "#b59a6c", fg: "#181410", font: '"Gochi Hand", cursive' },
  paper: { bg: "#e7e5dc", fg: "#222222", font: "Gudea, Arial, sans-serif" },
};
export function sign(lines: string[], w: number, h: number, style: SignStyle) {
  const c = document.createElement("canvas"); c.width = 768; c.height = Math.round((768 * h) / w);
  const g = c.getContext("2d")!, s = LOOK[style], map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const W = c.width, H = c.height;
    g.fillStyle = s.bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1400; i++) { g.fillStyle = i % 2 ? "rgba(0,0,0,.07)" : "rgba(255,255,255,.05)"; g.fillRect((i * 193) % W, (i * 71) % H, 2 + (i % 5), 2); }
    g.fillStyle = s.fg; g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach((t, i) => {
      g.save(); g.translate(W / 2, (H * (i + 0.75)) / (lines.length + 0.5));
      if (style === "marker") g.rotate(i % 2 ? 0.012 : -0.018);
      g.font = `${style === "paper" && !i ? "bold " : ""}${Math.round((H / (lines.length + 0.8)) * (i ? 0.66 : 0.95))}px ${s.font}`;
      g.fillText(t, 0, 0, W - 80); g.restore();
    });
    if (style === "stencil") for (const [x, y] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]]) { g.fillStyle = "#24241c"; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    else { g.fillStyle = "rgba(170,170,160,.75)"; g.fillRect(-10, 0, 70, 28); g.fillRect(W - 60, 0, 70, 28); }
    map.needsUpdate = true;
  };
  draw();
  document.fonts?.load(`40px ${s.font}`).then(draw, () => {});
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: 0xbbbbbb }));
}
