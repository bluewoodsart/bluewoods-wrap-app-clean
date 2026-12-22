import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import "./GenXZoneIntro.css";

// A procedural, original retro sci-fi title sequence. No third-party footage or music.
const layers = [0, 1, 2].map(layer => Array.from({length: 28}, (_, i) => ({
  x: 3 + ((i * 37 + layer * 17) % 94),
  y: 3 + ((i * 53 + layer * 23) % 94),
  size: 1 + ((i + layer) % 3) * .65,
  opacity: .28 + ((i * 7 + layer) % 6) * .10
})));

export default function GenXZoneIntro() {
  const stage = useRef<HTMLDivElement | null>(null);
  const [play, setPlay] = useState(0);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") { setPlay(1); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setPlay(current => current || 1); observer.disconnect(); }
    }, { threshold: .30 });
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={stage} className="genx-zone-stage" aria-label="The GenX Zone — Where is Generation X?">
    <div key={play} className={`genx-zone-scene ${play > 0 ? "genx-zone-playing" : ""}`}>
      <div className="genx-zone-nebula" aria-hidden="true" />
      {layers.map((stars, layer) => <div key={layer} aria-hidden="true" className={`genx-zone-stars genx-zone-stars-${layer}`}>
        {stars.map((star,i) => <i key={i} style={{left: star.x+"%",top:star.y+"%",width:star.size,height:star.size,opacity:star.opacity}} />)}
      </div>)}
      <div className="genx-zone-vignette" aria-hidden="true" />
      <div className="genx-zone-title">
        <span className="genx-zone-the">The</span>
        <strong>GenX</strong>
        <span className="genx-zone-word">ZONE</span>
        <span className="genx-zone-question">Where is Generation X?</span>
      </div>
    </div>
    <button type="button" onClick={() => setPlay(current => current + 1)} className="genx-zone-replay" aria-label="Replay GenX Zone intro"><RotateCcw size={14} /> Replay</button>
  </div>;
}
