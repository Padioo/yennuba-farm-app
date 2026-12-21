import { useEffect, useState } from "react";
import { Ic, locOf } from "../lib/model";
import { useApp } from "../context";

/* =====================================================================
   Live weather for the farm (Open-Meteo, free, no key). Cached for
   30 minutes on the device. Falls back gracefully when offline.
   ===================================================================== */

const CACHE = "yennuba-weather-v1";

type Wx = { t: number; feels: number; hum: number; wind: number; rain: number; code: number; hi: number; lo: number; pop: number; at: number };

export function wxKind(code: number) {
  if (code === 0) return { k: "sun", label: "Sunny" };
  if (code <= 2) return { k: "partly", label: "Partly cloudy" };
  if (code === 3) return { k: "cloud", label: "Cloudy" };
  if (code === 45 || code === 48) return { k: "fog", label: "Foggy" };
  if (code >= 51 && code <= 57) return { k: "rain", label: "Drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { k: "rain", label: "Rain" };
  if (code >= 71 && code <= 77) return { k: "cloud", label: "Snow" };
  if (code >= 95) return { k: "storm", label: "Thunderstorm" };
  return { k: "partly", label: "Fair" };
}

export function useWeather(loc) {
  const key = loc ? `${loc.lat.toFixed(3)},${loc.lon.toFixed(3)}` : "";
  const [wx, setWx] = useState<Wx | null>(() => {
    try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); return c && c.key === key ? c.data : null; } catch (e) { return null; }
  });
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  useEffect(() => {
    if (!loc) return;
    if (wx && Date.now() - wx.at < 30 * 60 * 1000) return;
    let dead = false;
    setState("loading");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => {
        if (dead) return;
        const c = j.current, dd = j.daily;
        const data: Wx = { t: c.temperature_2m, feels: c.apparent_temperature, hum: c.relative_humidity_2m, wind: c.wind_speed_10m, rain: c.precipitation, code: c.weather_code, hi: dd.temperature_2m_max[0], lo: dd.temperature_2m_min[0], pop: dd.precipitation_probability_max?.[0] ?? 0, at: Date.now() };
        setWx(data);
        setState("idle");
        try { localStorage.setItem(CACHE, JSON.stringify({ key, data })); } catch (e) { /* ignore */ }
      })
      .catch(() => { if (!dead) setState("error"); });
    return () => { dead = true; };
  }, [key]);
  return { wx: loc ? wx : null, state };
}

/** animated illustration: sun, cloud, rain, storm, fog */
export function WxArt({ kind, night = false }) {
  const sun = kind === "sun" || kind === "partly";
  const cloud = kind !== "sun";
  return (
    <svg viewBox="0 0 120 100" className={"wx-art " + kind} aria-hidden="true">
      <defs>
        <radialGradient id="wxsun" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={night ? "#F4F1DE" : "#FFE27A"} /><stop offset="1" stopColor={night ? "#C9C3A6" : "#F6A609"} /></radialGradient>
        <linearGradient id="wxcloud" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#DCE3EA" /></linearGradient>
        <linearGradient id="wxdark" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#B8C2CE" /><stop offset="1" stopColor="#8794A3" /></linearGradient>
      </defs>
      {sun && (
        <g className="wx-sun" transform={kind === "partly" ? "translate(-8,-6)" : "translate(0,4)"}>
          {!night && <g className="wx-rays">{Array.from({ length: 10 }).map((_, i) => <rect key={i} x="68" y="14" width="4" height="9" rx="2" fill="#FBBF24" transform={`rotate(${i * 36} 70 44)`} />)}</g>}
          <circle cx="70" cy="44" r="17" fill="url(#wxsun)" />
        </g>
      )}
      {cloud && (
        <g className="wx-cloud">
          <path d="M30 78h52a16 16 0 0 0 1-32 22 22 0 0 0-42-4 15 15 0 0 0-11 36z" fill={kind === "storm" || kind === "rain" ? "url(#wxdark)" : "url(#wxcloud)"} stroke="rgba(15,40,30,.06)" />
        </g>
      )}
      {(kind === "rain" || kind === "storm") && (
        <g className="wx-rain">{[38, 52, 66, 80].map((x, i) => <line key={x} x1={x} y1="84" x2={x - 4} y2="94" stroke="#4F8FE8" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: `${i * 0.18}s` }} />)}</g>
      )}
      {kind === "storm" && <path className="wx-bolt" d="M60 78l-7 13h7l-4 10 12-15h-7l4-8z" fill="#FBBF24" />}
      {kind === "fog" && <g className="wx-fog">{[84, 92].map((y) => <rect key={y} x="26" y={y} width="64" height="4" rx="2" fill="#C5CED7" />)}</g>}
    </svg>
  );
}

export default function Weather() {
  const { s, go } = useApp();
  const loc = locOf(s.meta);
  const { wx, state } = useWeather(loc);
  const h = new Date().getHours();
  const night = h < 6 || h >= 19;
  const kind = wx ? wxKind(wx.code) : null;
  const spray = wx ? wx.wind < 15 && wx.rain === 0 && wx.pop < 40 : null;
  return (
    <div className="wx" aria-live="polite">
      <div className="wx-h">
        <button className="wx-loc" onClick={() => go("settings")} title="Change farm location"><Ic n="MapPin" s={14} /><span>{loc ? loc.name : "Set farm location"}</span></button>
        {wx && <span className={"wx-spray" + (spray ? "" : " no")} title="Wind under 15 km/h, no rain now and under 40% chance of rain today"><Ic n="SprayCan" s={13} />{spray ? "Good to spray" : "Hold spraying"}</span>}
      </div>
      {wx ? (
        <>
          <div className="wx-m">
            <WxArt kind={kind.k} night={night} />
            <div className="wx-t">{Math.round(wx.t)}°</div>
            <div className="wx-c"><b>{kind.label}</b><small>H {Math.round(wx.hi)}° · L {Math.round(wx.lo)}° · feels {Math.round(wx.feels)}°</small></div>
          </div>
          <div className="wx-g">
            <div><small><Ic n="Droplet" s={12} />Humidity</small><b>{Math.round(wx.hum)}%</b></div>
            <div><small><Ic n="CloudRain" s={12} />Rain</small><b>{Math.round(wx.pop)}%</b></div>
            <div><small><Ic n="Wind" s={12} />Wind</small><b>{Math.round(wx.wind)}<span style={{ fontSize: 11, fontWeight: 600, opacity: 0.7 }}> km/h</span></b></div>
          </div>
        </>
      ) : !loc ? (
        <p style={{ fontSize: 14, color: "var(--on-forest-2)" }}>Add your farm’s town in Settings to see live weather and spray conditions.</p>
      ) : state === "error" ? (
        <p style={{ fontSize: 14, color: "var(--on-forest-2)" }}>Live weather is unavailable right now. It will refresh when the connection is back.</p>
      ) : (
        <>
          <div className="wx-m"><i className="skel" style={{ width: 64, height: 48, borderRadius: 12 }} /><i className="skel" style={{ width: 70, height: 36 }} /><span style={{ flex: 1 }} /><i className="skel" style={{ width: 90, height: 30 }} /></div>
          <div className="wx-g">{[0, 1, 2].map((k) => <i key={k} className="skel" style={{ height: 46, borderRadius: 10 }} />)}</div>
        </>
      )}
    </div>
  );
}
