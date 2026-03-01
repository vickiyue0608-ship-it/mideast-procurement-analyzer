import { useState, useEffect, useCallback } from "react";

const RISK_COLORS = {
  高: { bg: "#ff2d2d", text: "#fff", badge: "#7a0000" },
  中: { bg: "#ff8c00", text: "#fff", badge: "#7a3d00" },
  低: { bg: "#00c853", text: "#fff", badge: "#005c24" },
};

const SUPPLY_CATEGORIES = [
  { id: "semiconductor", label: "半导体/芯片", icon: "⬡" },
  { id: "display", label: "显示面板", icon: "▭" },
  { id: "battery", label: "电池/储能", icon: "▮" },
  { id: "pcb", label: "PCB/基板", icon: "⊞" },
  { id: "rare_earth", label: "稀土/金属", icon: "◈" },
  { id: "logistics", label: "物流/运输", icon: "⟳" },
];

const systemPrompt = `你是一名专注于地缘政治与供应链风险的资深分析师，专长于消费电子行业采购风险评估。

当用户请求分析时，请搜索最新的中东地区局势新闻（包括以色列、伊朗、沙特、土耳其、红海、霍尔木兹海峡、苏伊士运河等相关区域），并评估对消费电子行业采购的影响。

请严格按照以下JSON格式输出，不要包含任何其他文字或markdown标记：
{
  "summary": "整体局势概述（2-3句话）",
  "risk_level": "高|中|低",
  "news_items": [
    {
      "title": "新闻标题",
      "date": "日期",
      "source": "来源",
      "region": "涉及地区",
      "content": "简要内容（1-2句）",
      "impact": "对采购的直接影响"
    }
  ],
  "supply_impacts": {
    "semiconductor": {"risk": "高|中|低", "detail": "影响说明"},
    "display": {"risk": "高|中|低", "detail": "影响说明"},
    "battery": {"risk": "高|中|低", "detail": "影响说明"},
    "pcb": {"risk": "高|中|低", "detail": "影响说明"},
    "rare_earth": {"risk": "高|中|低", "detail": "影响说明"},
    "logistics": {"risk": "高|中|低", "detail": "影响说明"}
  },
  "recommendations": [
    "采购建议1",
    "采购建议2",
    "采购建议3",
    "采购建议4"
  ],
  "price_outlook": "价格走势预测（1-2句）",
  "updated_at": "分析时间"
}`;

async function fetchAnalysis() {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": import.meta.env.VITE_ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: `请搜索今天最新的中东局势新闻，分析当前局势对消费电子行业采购的影响，包括供应链风险、价格趋势和采购建议。请返回JSON格式数据。今天日期：${new Date().toLocaleDateString("zh-CN")}`,
        },
      ],
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(`API错误 ${response.status}: ${data.error?.message || "请检查 API Key 是否正确"}`);
  }
  if (!data.content) {
    throw new Error(`返回数据格式异常: ${JSON.stringify(data)}`);
  }

  const textContent = data.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");

  const jsonMatch = textContent.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("无法解析返回数据");
  return JSON.parse(jsonMatch[0]);
}

// ── Sparkline mini-chart ─────────────────────────────────────────────────────
function Sparkline({ risk }) {
  const colors = { 高: "#ff2d2d", 中: "#ff8c00", 低: "#00c853" };
  const heights = { 高: [20, 35, 28, 45, 38, 50, 42], 中: [20, 28, 22, 32, 25, 30, 27], 低: [20, 18, 22, 19, 24, 20, 22] };
  const pts = heights[risk] || heights["低"];
  const color = colors[risk] || colors["低"];
  const w = 80, h = 56;
  const xs = pts.map((_, i) => (i / (pts.length - 1)) * w);
  const ys = pts.map((v) => h - v);
  const path = xs.map((x, i) => `${i === 0 ? "M" : "L"}${x},${ys[i]}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <defs>
        <linearGradient id={`sg-${risk}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L${w},${h} L0,${h} Z`} fill={`url(#sg-${risk})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Risk badge ───────────────────────────────────────────────────────────────
function RiskBadge({ risk, size = "sm" }) {
  const c = RISK_COLORS[risk] || RISK_COLORS["低"];
  const pad = size === "lg" ? "6px 18px" : "3px 10px";
  const fs = size === "lg" ? "15px" : "11px";
  return (
    <span
      style={{
        background: c.bg,
        color: c.text,
        padding: pad,
        borderRadius: "3px",
        fontSize: fs,
        fontWeight: 700,
        letterSpacing: "0.08em",
        fontFamily: "'DM Mono', monospace",
        display: "inline-block",
      }}
    >
      {risk}风险
    </span>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const runAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAnalysis();
      setData(result);
      setLastUpdated(new Date());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto refresh every 30 minutes
  useEffect(() => {
    if (!autoRefresh) { setCountdown(0); return; }
    const INTERVAL = 30 * 60;
    setCountdown(INTERVAL);
    const tick = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) { runAnalysis(); return INTERVAL; }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [autoRefresh, runAnalysis]);

  const fmtCountdown = (s) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

  const overall = data?.risk_level;
  const accent = overall ? RISK_COLORS[overall]?.bg : "#c8a96e";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0a0a0f",
        color: "#e8e0d0",
        fontFamily: "'IBM Plex Sans', 'Noto Sans SC', sans-serif",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Grid background */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(200,169,110,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(200,169,110,0.04) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          pointerEvents: "none",
        }}
      />

      {/* Top accent line */}
      <div style={{ height: "3px", background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

      {/* ── Header ── */}
      <header
        style={{
          padding: "28px 40px 20px",
          borderBottom: "1px solid rgba(200,169,110,0.15)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 11, letterSpacing: "0.3em", color: "#c8a96e", textTransform: "uppercase", marginBottom: 6 }}>
            GEOPOLITICAL RISK MONITOR
          </div>
          <h1 style={{ margin: 0, fontSize: "clamp(20px,3vw,28px)", fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.1 }}>
            中东局势 · 消费电子采购风险仪表盘
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {data && <RiskBadge risk={overall} size="lg" />}
          <button
            onClick={() => setAutoRefresh((v) => !v)}
            style={{
              background: autoRefresh ? "rgba(200,169,110,0.15)" : "transparent",
              border: `1px solid ${autoRefresh ? "#c8a96e" : "rgba(200,169,110,0.3)"}`,
              color: "#c8a96e",
              padding: "8px 16px",
              borderRadius: 4,
              cursor: "pointer",
              fontSize: 12,
              letterSpacing: "0.1em",
              fontFamily: "'DM Mono', monospace",
            }}
          >
            {autoRefresh ? `⏱ ${fmtCountdown(countdown)}` : "⏱ 自动刷新"}
          </button>
          <button
            onClick={runAnalysis}
            disabled={loading}
            style={{
              background: loading ? "rgba(200,169,110,0.1)" : "#c8a96e",
              color: loading ? "#c8a96e" : "#0a0a0f",
              border: "none",
              padding: "8px 22px",
              borderRadius: 4,
              cursor: loading ? "not-allowed" : "pointer",
              fontWeight: 700,
              fontSize: 13,
              letterSpacing: "0.05em",
              transition: "all 0.2s",
            }}
          >
            {loading ? "分析中..." : "▶ 立即分析"}
          </button>
        </div>
      </header>

      {/* ── Status bar ── */}
      {lastUpdated && (
        <div
          style={{
            padding: "8px 40px",
            background: "rgba(200,169,110,0.05)",
            borderBottom: "1px solid rgba(200,169,110,0.1)",
            fontSize: 11,
            color: "rgba(200,169,110,0.7)",
            fontFamily: "'DM Mono', monospace",
            letterSpacing: "0.05em",
          }}
        >
          上次更新：{lastUpdated.toLocaleString("zh-CN")} · 数据来源：Claude AI + 实时网络搜索
          {autoRefresh && <span style={{ marginLeft: 16 }}>· 下次刷新：{fmtCountdown(countdown)}</span>}
        </div>
      )}

      <main style={{ padding: "32px 40px", maxWidth: 1280, margin: "0 auto" }}>
        {/* ── Empty state ── */}
        {!data && !loading && !error && (
          <div
            style={{
              textAlign: "center",
              padding: "80px 20px",
              opacity: 0.7,
            }}
          >
            <div style={{ fontSize: 64, marginBottom: 20, opacity: 0.3 }}>◎</div>
            <div style={{ fontSize: 18, marginBottom: 10, fontWeight: 600 }}>点击「立即分析」开始监测</div>
            <div style={{ fontSize: 13, color: "rgba(232,224,208,0.5)", maxWidth: 400, margin: "0 auto" }}>
              系统将自动搜索最新中东局势新闻，并分析对消费电子供应链的影响
            </div>
          </div>
        )}

        {/* ── Loading ── */}
        {loading && (
          <div style={{ textAlign: "center", padding: "80px 20px" }}>
            <div
              style={{
                width: 48,
                height: 48,
                border: "2px solid rgba(200,169,110,0.2)",
                borderTop: "2px solid #c8a96e",
                borderRadius: "50%",
                animation: "spin 1s linear infinite",
                margin: "0 auto 24px",
              }}
            />
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            <div style={{ fontSize: 15, color: "#c8a96e" }}>正在搜索最新新闻并分析影响...</div>
            <div style={{ fontSize: 12, color: "rgba(200,169,110,0.5)", marginTop: 8 }}>
              通过 Claude AI 实时联网搜索分析
            </div>
          </div>
        )}

        {/* ── Error ── */}
        {error && (
          <div
            style={{
              background: "rgba(255,45,45,0.08)",
              border: "1px solid rgba(255,45,45,0.3)",
              borderRadius: 6,
              padding: "20px 24px",
              marginBottom: 24,
            }}
          >
            <div style={{ color: "#ff6b6b", fontWeight: 700, marginBottom: 4 }}>分析失败</div>
            <div style={{ fontSize: 13, opacity: 0.8 }}>{error}</div>
          </div>
        )}

        {/* ── Data display ── */}
        {data && !loading && (
          <>
            {/* Tabs */}
            <div style={{ display: "flex", gap: 4, marginBottom: 28, borderBottom: "1px solid rgba(200,169,110,0.15)" }}>
              {[
                { id: "overview", label: "总览" },
                { id: "news", label: `新闻 (${data.news_items?.length || 0})` },
                { id: "supply", label: "供应链分析" },
                { id: "strategy", label: "采购建议" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    background: "none",
                    border: "none",
                    borderBottom: activeTab === t.id ? `2px solid ${accent}` : "2px solid transparent",
                    color: activeTab === t.id ? "#e8e0d0" : "rgba(232,224,208,0.4)",
                    padding: "10px 18px",
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: activeTab === t.id ? 700 : 400,
                    transition: "all 0.15s",
                    letterSpacing: "0.05em",
                    marginBottom: -1,
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* ── Overview tab ── */}
            {activeTab === "overview" && (
              <div>
                {/* Summary card */}
                <div
                  style={{
                    background: "rgba(200,169,110,0.06)",
                    border: `1px solid rgba(200,169,110,0.2)`,
                    borderLeft: `4px solid ${accent}`,
                    borderRadius: 6,
                    padding: "20px 24px",
                    marginBottom: 24,
                  }}
                >
                  <div style={{ fontSize: 11, letterSpacing: "0.2em", color: "#c8a96e", marginBottom: 10, textTransform: "uppercase" }}>
                    局势综述
                  </div>
                  <p style={{ margin: 0, lineHeight: 1.7, fontSize: 14 }}>{data.summary}</p>
                </div>

                {/* Supply grid */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                    gap: 16,
                    marginBottom: 24,
                  }}
                >
                  {SUPPLY_CATEGORIES.map((cat) => {
                    const info = data.supply_impacts?.[cat.id];
                    const risk = info?.risk || "低";
                    const c = RISK_COLORS[risk];
                    return (
                      <div
                        key={cat.id}
                        style={{
                          background: "rgba(255,255,255,0.02)",
                          border: `1px solid ${c.bg}33`,
                          borderRadius: 6,
                          padding: "16px 18px",
                          position: "relative",
                          overflow: "hidden",
                        }}
                      >
                        <div style={{ position: "absolute", bottom: 0, right: 0, opacity: 0.15 }}>
                          <Sparkline risk={risk} />
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                          <span style={{ fontSize: 20 }}>{cat.icon}</span>
                          <RiskBadge risk={risk} />
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>{cat.label}</div>
                        <div style={{ fontSize: 12, color: "rgba(232,224,208,0.55)", lineHeight: 1.5 }}>{info?.detail || "—"}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Price outlook */}
                <div
                  style={{
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid rgba(200,169,110,0.15)",
                    borderRadius: 6,
                    padding: "16px 24px",
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                  }}
                >
                  <div style={{ fontSize: 28, opacity: 0.6 }}>📈</div>
                  <div>
                    <div style={{ fontSize: 11, letterSpacing: "0.2em", color: "#c8a96e", marginBottom: 4, textTransform: "uppercase" }}>
                      价格走势预测
                    </div>
                    <div style={{ fontSize: 13, lineHeight: 1.6 }}>{data.price_outlook}</div>
                  </div>
                </div>
              </div>
            )}

            {/* ── News tab ── */}
            {activeTab === "news" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(data.news_items || []).map((item, i) => (
                  <div
                    key={i}
                    style={{
                      background: "rgba(255,255,255,0.02)",
                      border: "1px solid rgba(200,169,110,0.12)",
                      borderRadius: 6,
                      padding: "18px 22px",
                      display: "grid",
                      gridTemplateColumns: "1fr auto",
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
                        <span
                          style={{
                            background: "rgba(200,169,110,0.1)",
                            border: "1px solid rgba(200,169,110,0.2)",
                            color: "#c8a96e",
                            fontSize: 10,
                            padding: "2px 8px",
                            borderRadius: 2,
                            fontFamily: "'DM Mono', monospace",
                            letterSpacing: "0.05em",
                          }}
                        >
                          {item.region}
                        </span>
                        <span style={{ fontSize: 11, color: "rgba(232,224,208,0.35)", fontFamily: "'DM Mono', monospace" }}>
                          {item.date} · {item.source}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, lineHeight: 1.4 }}>{item.title}</div>
                      <div style={{ fontSize: 13, color: "rgba(232,224,208,0.65)", lineHeight: 1.6, marginBottom: 10 }}>{item.content}</div>
                      <div
                        style={{
                          fontSize: 12,
                          padding: "8px 12px",
                          background: "rgba(200,169,110,0.06)",
                          borderLeft: "3px solid #c8a96e",
                          borderRadius: "0 3px 3px 0",
                          color: "#e8d5a0",
                          lineHeight: 1.5,
                        }}
                      >
                        <strong>采购影响：</strong> {item.impact}
                      </div>
                    </div>
                    <div style={{ fontSize: 28, opacity: 0.2, alignSelf: "flex-start" }}>▸</div>
                  </div>
                ))}
              </div>
            )}

            {/* ── Supply chain tab ── */}
            {activeTab === "supply" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {SUPPLY_CATEGORIES.map((cat) => {
                  const info = data.supply_impacts?.[cat.id];
                  const risk = info?.risk || "低";
                  const c = RISK_COLORS[risk];
                  return (
                    <div
                      key={cat.id}
                      style={{
                        background: "rgba(255,255,255,0.02)",
                        border: `1px solid ${c.bg}33`,
                        borderRadius: 6,
                        padding: "16px 22px",
                        display: "grid",
                        gridTemplateColumns: "180px 1fr auto",
                        alignItems: "center",
                        gap: 20,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 22 }}>{cat.icon}</span>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{cat.label}</span>
                      </div>
                      <div style={{ fontSize: 13, color: "rgba(232,224,208,0.7)", lineHeight: 1.5 }}>{info?.detail || "—"}</div>
                      <RiskBadge risk={risk} />
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── Strategy tab ── */}
            {activeTab === "strategy" && (
              <div>
                <div style={{ marginBottom: 24, color: "rgba(232,224,208,0.5)", fontSize: 13, lineHeight: 1.6 }}>
                  基于当前中东局势分析，以下为针对消费电子行业的具体采购行动建议：
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px,1fr))", gap: 14 }}>
                  {(data.recommendations || []).map((rec, i) => (
                    <div
                      key={i}
                      style={{
                        background: "rgba(200,169,110,0.04)",
                        border: "1px solid rgba(200,169,110,0.18)",
                        borderRadius: 6,
                        padding: "18px 20px",
                        display: "flex",
                        gap: 14,
                        alignItems: "flex-start",
                      }}
                    >
                      <span
                        style={{
                          background: "#c8a96e",
                          color: "#0a0a0f",
                          borderRadius: 3,
                          width: 24,
                          height: 24,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 800,
                          fontSize: 12,
                          flexShrink: 0,
                          fontFamily: "'DM Mono', monospace",
                        }}
                      >
                        {i + 1}
                      </span>
                      <span style={{ fontSize: 13, lineHeight: 1.65, flex: 1 }}>{rec}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer
        style={{
          marginTop: 48,
          padding: "16px 40px",
          borderTop: "1px solid rgba(200,169,110,0.1)",
          fontSize: 11,
          color: "rgba(200,169,110,0.3)",
          fontFamily: "'DM Mono', monospace",
          letterSpacing: "0.05em",
        }}
      >
        POWERED BY CLAUDE AI · REAL-TIME WEB SEARCH · 仅供参考，不构成投资或采购建议
      </footer>
    </div>
  );
}
