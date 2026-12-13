import { useState } from "react";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "";

export default function App() {
  const [form, setForm] = useState({
    role: "",
    location: "",
    seniority: "",
    workMode: "",
    currency: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [threadId, setThreadId] = useState(null);
  const [pauseData, setPauseData] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [viewMode, setViewMode] = useState("formatted"); // formatted | markdown | json

  async function handleStart(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    setPauseData(null);
    setResult(null);

    try {
      const { data } = await axios.post(`${API_BASE}/api/runs`, form);
      setThreadId(data.threadId);
      if (data.status === "paused") {
        setPauseData(data.interrupt);
        setAnswers(data.interrupt.questions.map(() => ""));
      } else {
        setResult(data);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResume(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { data } = await axios.post(`${API_BASE}/api/runs/${threadId}/resume`, { answers });
      if (data.status === "paused") {
        setPauseData(data.interrupt);
        setAnswers(data.interrupt.questions.map(() => ""));
      } else {
        setPauseData(null);
        setResult(data);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  const brief = result?.marketBrief;
  const outlookClass = brief?.hiringOutlook?.rating?.startsWith("Hard")
    ? "Hard"
    : brief?.hiringOutlook?.rating;

  return (
    <div className="container">
      <div className="header">
        <h1>Talent Market Scout Agent</h1>
        <p>LangGraph.js human-in-the-loop market brief backed by real Adzuna job postings</p>
      </div>

      {error && <div className="error">{error}</div>}

      {/* Step 1: Hiring Request Form */}
      <form className="card" onSubmit={handleStart}>
        <div className="grid">
          <div className="field">
            <label>Role *</label>
            <input
              required
              placeholder="e.g., Data Analyst or Engineer"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Location *</label>
            <input
              required
              placeholder="e.g., Bangalore or Texas"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Seniority (optional)</label>
            <input
              placeholder="e.g., Senior, Junior"
              value={form.seniority}
              onChange={(e) => setForm({ ...form, seniority: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Currency (optional, remembered across runs)</label>
            <input
              placeholder="e.g., INR, USD, GBP"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            />
          </div>
        </div>
        <button className="btn" type="submit" disabled={loading}>
          {loading ? "Scouting market..." : "Run Scout Agent"}
        </button>
      </form>

      {/* Step 2: HITL Pause Card */}
      {pauseData && (
        <form className="card" onSubmit={handleResume}>
          <h3>Clarification Needed</h3>
          <p style={{ color: "#64748b", marginTop: 0 }}>{pauseData.reason}</p>
          {pauseData.questions.map((q, idx) => (
            <div className="field" key={idx}>
              <label>
                Q{idx + 1}: {q}
              </label>
              <input
                placeholder="Type your answer (or leave blank for standard assumption)"
                value={answers[idx] || ""}
                onChange={(e) => {
                  const next = [...answers];
                  next[idx] = e.target.value;
                  setAnswers(next);
                }}
              />
            </div>
          ))}
          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Resuming..." : "Submit & Resume"}
          </button>
        </form>
      )}

      {/* Step 5: Market Brief Output */}
      {brief && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0 }}>Market Brief</h2>
            <div>
              <button
                type="button"
                className={`btn ${viewMode === "formatted" ? "" : "btn-secondary"}`}
                onClick={() => setViewMode("formatted")}
              >
                Formatted
              </button>
              <button
                type="button"
                className={`btn ${viewMode === "markdown" ? "" : "btn-secondary"}`}
                onClick={() => setViewMode("markdown")}
              >
                Markdown
              </button>
              <button
                type="button"
                className={`btn ${viewMode === "json" ? "" : "btn-secondary"}`}
                onClick={() => setViewMode("json")}
              >
                JSON
              </button>
            </div>
          </div>

          {viewMode === "formatted" && (
            <div style={{ marginTop: 16 }}>
              <p>{brief.summary}</p>
              <p>
                <strong>Hiring Outlook: </strong>
                <span className={`badge badge-${outlookClass}`}>{brief.hiringOutlook.rating}</span>
                {brief.hiringOutlook.reason}
              </p>

              <h4>Key Insights</h4>
              <ul>
                {brief.insights.map((ins, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>
                    <span className={`badge badge-${ins.confidence}`}>
                      {ins.confidence} ({ins.postingsCount})
                    </span>
                    {ins.finding}
                  </li>
                ))}
              </ul>

              <h4>Recommendations</h4>
              <ul>
                <li>
                  <strong>Suggested Title:</strong> {brief.recommendations.suggestedTitle}
                </li>
                <li>
                  <strong>Salary Band:</strong> {brief.recommendations.salaryBand}
                </li>
                <li>
                  <strong>Top Skills:</strong> {brief.recommendations.topSkillsToLeadWith.join(", ")}
                </li>
              </ul>

              <h4>Run Notes ({brief.runNotes.postingsAnalysed} postings analysed)</h4>
              <ul>
                {brief.runNotes.questionsAskedAndAnswers.map((qa, i) => (
                  <li key={i}>{qa}</li>
                ))}
                {brief.runNotes.assumptions.map((a, i) => (
                  <li key={`a-${i}`} style={{ color: "#64748b" }}>
                    Assumption: {a}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {viewMode === "markdown" && <pre>{result.markdownBrief}</pre>}
          {viewMode === "json" && <pre>{JSON.stringify(brief, null, 2)}</pre>}
        </div>
      )}
    </div>
  );
}
