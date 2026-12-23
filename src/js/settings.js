(() => {
  const defaults = { volume: 70, quality: "alta", resolution: "auto", aa: "on" };
  let values = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem("izakaya-settings") || "{}");
    if (saved && typeof saved === "object") values = { ...defaults, ...saved };
  } catch (_) {}

  let audioContext = null;
  let masterGain = null;
  const uiScale = { auto: 1, "1920x1080": 1, "1600x900": 0.94, "1366x768": 0.88 };
  const save = () => {
    try { localStorage.setItem("izakaya-settings", JSON.stringify(values)); } catch (_) {}
  };
  const apply = () => {
    document.documentElement.dataset.quality = values.quality;
    document.documentElement.style.setProperty("--ui-scale", String(uiScale[values.resolution] ?? 1));
    if (masterGain) masterGain.gain.value = values.volume / 100 * 0.16;
  };
  const ensureAudio = () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    if (!audioContext) {
      audioContext = new Audio();
      masterGain = audioContext.createGain();
      masterGain.gain.value = values.volume / 100 * 0.16;
      masterGain.connect(audioContext.destination);
    }
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  };
  const playUiSound = (kind = "move") => {
    if (values.volume <= 0) return;
    const ctx = ensureAudio();
    if (!ctx || !masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const tones = kind === "confirm" ? [620, 880] : kind === "back" ? [440, 330] : [520];
    osc.type = "triangle";
    osc.frequency.setValueAtTime(tones[0], now);
    if (tones[1]) osc.frequency.exponentialRampToValueAtTime(tones[1], now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.55, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "confirm" ? 0.16 : 0.09));
    osc.connect(gain); gain.connect(masterGain);
    osc.start(now); osc.stop(now + 0.18);
  };

  window.GameSettings = {
    get: key => values[key],
    all: () => ({ ...values }),
    set(key, value) {
      if (!(key in defaults)) return;
      values[key] = value;
      save(); apply();
      if (key === "volume") playUiSound("move");
    },
    reset() { values = { ...defaults }; save(); apply(); },
    apply,
    playUiSound
  };
  apply();
})();
