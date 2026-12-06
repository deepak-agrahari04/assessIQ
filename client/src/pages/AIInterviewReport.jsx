import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;

function ScoreBar({ score, max = 10, color = "indigo" }) {
  const pct = Math.round((score / max) * 100);
  const colors = {
    indigo: "bg-indigo-500",
    green: "bg-green-500",
    blue: "bg-blue-500",
    amber: "bg-amber-500",
    red: "bg-red-500",
  };
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 bg-gray-100 rounded-full h-2">
        <div
          className={`${colors[color]} h-2 rounded-full transition-all duration-700`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-sm font-semibold w-10 text-right">{score}/{max}</span>
    </div>
  );
}

function recommendationStyle(rec) {
  const map = {
    "Strong Hire": "bg-emerald-100 text-emerald-800 border-emerald-300",
    Hire: "bg-green-100 text-green-800 border-green-300",
    Consider: "bg-yellow-100 text-yellow-800 border-yellow-300",
    Reject: "bg-red-100 text-red-800 border-red-300",
    Pending: "bg-gray-100 text-gray-700 border-gray-300",
  };
  return map[rec] || "bg-gray-100 text-gray-700 border-gray-300";
}

export default function AIInterviewReport() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [pollingForReport, setPollingForReport] = useState(false);

  const fetchData = () => {
    return axios
      .get(`${API}/session/${sessionId}/report`, { withCredentials: true })
      .then((r) => {
        setData(r.data);
        setLoading(false);
        if (!r.data.report) setPollingForReport(true);
      })
      .catch(() => {
        setError("Failed to load report. Please ensure you are signed in as the company.");
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchData();
  }, [sessionId]);

  // Poll for report if not generated yet
  useEffect(() => {
    if (!pollingForReport) return;
    const interval = setInterval(async () => {
      try {
        const r = await axios.get(`${API}/session/${sessionId}/report`, { withCredentials: true });
        if (r.data.report) {
          setData(r.data);
          setPollingForReport(false);
          clearInterval(interval);
        }
      } catch {}
    }, 4000);
    return () => clearInterval(interval);
  }, [pollingForReport, sessionId]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-600">Loading report...</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <p className="text-red-600 mb-4">{error}</p>
        <button onClick={() => navigate(-1)} className="px-4 py-2 bg-indigo-600 text-white rounded-lg">Go Back</button>
      </div>
    </div>
  );

  const { report, session, events, transcript, interview } = data || {};

  const monitoringEvents = (events || []).filter(
    (e) => !["interview_start","interview_end","question_asked","response_submitted","consent_given","interview_start"].includes(e.type)
  );

  const durationMins = session ? Math.floor((session.durationSeconds || 0) / 60) : 0;
  const durationSecs = session ? (session.durationSeconds || 0) % 60 : 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-gray-500 hover:text-gray-700">←</button>
          <div>
            <h1 className="text-xl font-bold">Interview Report</h1>
            <p className="text-sm text-gray-500">{session?.candidateName} · {interview?.jobRole}</p>
          </div>
        </div>
        {report && (
          <span className={`px-3 py-1 rounded-full border text-sm font-semibold ${recommendationStyle(report.recommendation)}`}>
            {report.recommendation}
          </span>
        )}
      </div>

      {/* Disqualification Notice (if applicable) */}
      {session?.status === "Disqualified" && (
        <div className="max-w-5xl mx-auto px-6 pt-4">
          <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-sm text-red-800 flex gap-2">
            <span>🚫</span>
            <span>
              <strong>Session Disqualified:</strong> {session.disqualificationReason || "Exceeded maximum allowed tab switches."} (Tab switches recorded: {session.tabSwitchCount ?? 4})
            </span>
          </div>
        </div>
      )}

      {/* Disclaimer */}
      <div className="max-w-5xl mx-auto px-6 pt-4">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800 flex gap-2">
          <span>⚠️</span>
          <span>
            <strong>Decision Support Only:</strong> This AI-generated report is intended to assist recruiters and should not be the sole basis for hiring decisions. Human review is recommended.
          </span>
        </div>
      </div>

      {/* Report Not Ready Yet */}
      {!report && (
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="bg-white rounded-xl border p-10 text-center">
            <div className="w-14 h-14 border-4 border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto mb-5" />
            <h3 className="text-lg font-semibold mb-2">Generating AI Report...</h3>
            <p className="text-gray-500 text-sm">The AI is evaluating the interview responses. This usually takes 15–30 seconds.</p>
          </div>
        </div>
      )}

      {report && (
        <div className="max-w-5xl mx-auto px-6 py-6">
          {/* Tabs */}
          <div className="flex flex-wrap gap-1 mb-6 bg-white border rounded-lg p-1 w-fit">
            {["overview", "questions", "transcript", "monitoring"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-md text-sm font-medium capitalize transition-colors ${
                  activeTab === tab ? "bg-indigo-600 text-white" : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Overview */}
          {activeTab === "overview" && (
            <div className="space-y-5">
              {/* Score Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: "Overall", value: report.overallScore, color: "indigo" },
                  { label: "Technical", value: report.technicalScore, color: "blue" },
                  { label: "Communication", value: report.communicationScore, color: "green" },
                  { label: "Problem Solving", value: report.problemSolvingScore, color: "amber" },
                ].map((s) => (
                  <div key={s.label} className="bg-white rounded-xl border p-5 text-center">
                    <div className={`text-3xl font-bold mb-1 ${
                      s.color === "indigo" ? "text-indigo-600" :
                      s.color === "blue" ? "text-blue-600" :
                      s.color === "green" ? "text-green-600" : "text-amber-600"
                    }`}>
                      {s.value}<span className="text-lg text-gray-400">/10</span>
                    </div>
                    <div className="text-sm text-gray-500">{s.label}</div>
                    <ScoreBar score={s.value} color={s.color} />
                  </div>
                ))}
              </div>

              {/* Candidate & Interview Info */}
              <div className="grid md:grid-cols-2 gap-5">
                <div className="bg-white rounded-xl border p-5">
                  <h3 className="font-semibold mb-3">Candidate Information</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span className="text-gray-500">Name</span><span className="font-medium">{report.candidateName}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Email</span><span className="font-medium">{report.candidateEmail}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Role Applied</span><span className="font-medium">{report.jobRole}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Duration</span><span className="font-medium">{durationMins}m {durationSecs}s</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Questions</span><span className="font-medium">{report.answeredQuestions}/{report.totalQuestions} answered</span></div>
                    {typeof report.avgResponseLatencySeconds === "number" && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Avg. Start Latency</span>
                        <span className={`font-medium ${report.avgResponseLatencySeconds >= 8 ? "text-amber-600" : ""}`}>
                          {report.avgResponseLatencySeconds}s
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="bg-white rounded-xl border p-5">
                  <h3 className="font-semibold mb-3">AI Recommendation</h3>
                  <div className={`inline-block px-4 py-2 rounded-full border font-semibold text-sm mb-3 ${recommendationStyle(report.recommendation)}`}>
                    {report.recommendation}
                  </div>
                  <p className="text-xs text-gray-500 italic">{report.disclaimer}</p>
                </div>
              </div>

              {/* Strengths & Improvements */}
              <div className="grid md:grid-cols-2 gap-5">
                <div className="bg-white rounded-xl border p-5">
                  <h3 className="font-semibold mb-3 text-green-700">✓ Strengths</h3>
                  {report.strengths?.length ? (
                    <ul className="space-y-2">
                      {report.strengths.map((s, i) => (
                        <li key={i} className="flex gap-2 text-sm"><span className="text-green-500 mt-0.5">•</span>{s}</li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-gray-400">None identified</p>}
                </div>
                <div className="bg-white rounded-xl border p-5">
                  <h3 className="font-semibold mb-3 text-amber-700">↑ Areas for Improvement</h3>
                  {report.improvements?.length ? (
                    <ul className="space-y-2">
                      {report.improvements.map((s, i) => (
                        <li key={i} className="flex gap-2 text-sm"><span className="text-amber-500 mt-0.5">•</span>{s}</li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-gray-400">None identified</p>}
                </div>
              </div>

              {/* Topics for review */}
              {report.topicsForReview?.length > 0 && (
                <div className="bg-white rounded-xl border p-5">
                  <h3 className="font-semibold mb-3">Topics Requiring Further Evaluation</h3>
                  <div className="flex flex-wrap gap-2">
                    {report.topicsForReview.map((t, i) => (
                      <span key={i} className="px-3 py-1 bg-orange-50 text-orange-700 border border-orange-200 rounded-full text-sm">{t}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Questions Tab */}
          {activeTab === "questions" && (
            <div className="space-y-4">
              {report.questionEvaluations?.length ? (
                report.questionEvaluations.map((qe, i) => (
                  <div key={i} className="bg-white rounded-xl border p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex gap-2 mb-1 flex-wrap">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-medium">Q{i + 1}</span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{qe.questionType}</span>
                          {typeof qe.responseLatencySeconds === "number" && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                qe.responseLatencySeconds >= 8
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              Start Latency: {qe.responseLatencySeconds}s
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-gray-900">{qe.questionText}</p>
                      </div>
                      <div className="text-right ml-4">
                        <div className="text-2xl font-bold text-indigo-600">{qe.overallScore}<span className="text-sm text-gray-400">/10</span></div>
                      </div>
                    </div>

                    {/* Candidate answer */}
                    <div className="bg-gray-50 rounded-lg p-3 mb-3">
                      <p className="text-xs text-gray-500 mb-1">Candidate Response:</p>
                      <p className="text-sm text-gray-700">{qe.transcript || <em className="text-gray-400">No response recorded</em>}</p>
                    </div>

                    {/* Sub-scores */}
                    <div className="grid grid-cols-3 gap-3 mb-3">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Technical</p>
                        <ScoreBar score={qe.technicalScore} color="blue" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Completeness</p>
                        <ScoreBar score={qe.completenessScore} color="green" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Clarity</p>
                        <ScoreBar score={qe.clarityScore} color="amber" />
                      </div>
                    </div>

                    {/* Feedback */}
                    {qe.feedback && (
                      <div className="text-sm text-gray-700 border-t pt-3">
                        <span className="text-xs font-semibold text-gray-500 block mb-1">AI Feedback:</span>
                        {qe.feedback}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="bg-white rounded-xl border p-10 text-center text-gray-500">
                  No question evaluations available.
                </div>
              )}
            </div>
          )}

          {/* Transcript Tab */}
          {activeTab === "transcript" && (
            <div className="bg-white rounded-xl border p-5">
              <h3 className="font-semibold mb-4">Full Interview Transcript</h3>
              {transcript?.entries?.length ? (
                <div className="space-y-3">
                  {transcript.entries.map((entry, idx) => (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-xl border ${
                        entry.speaker === "ai"
                          ? "bg-indigo-50/50 border-indigo-100"
                          : "bg-gray-50 border-gray-200"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className={`font-semibold ${entry.speaker === "ai" ? "text-indigo-700" : "text-gray-800"}`}>
                          {entry.speaker === "ai" ? `🤖 AI Interviewer (Q${(entry.questionIndex ?? 0) + 1})` : `👤 ${report.candidateName}`}
                        </span>
                        <span className="text-gray-400">
                          {entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString() : ""}
                        </span>
                      </div>
                      <p className="text-sm text-gray-800 leading-relaxed">{entry.text}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400 text-center py-6">No transcript entries recorded.</p>
              )}
            </div>
          )}

          {/* Monitoring Tab */}
          {activeTab === "monitoring" && (
            <div className="space-y-4">
              {/* Webcam Snapshots Gallery */}
              <div className="bg-white rounded-xl border p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold">Webcam Monitoring Snapshots</h3>
                  <span className="text-sm text-gray-500">{session?.snapshots?.length || 0} snapshot(s)</span>
                </div>
                {session?.snapshots?.length ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {session.snapshots.map((snap, idx) => (
                      <div key={idx} className="border rounded-lg overflow-hidden bg-gray-100">
                        <img
                          src={snap.url}
                          alt={`Snapshot ${idx + 1}`}
                          className="w-full h-28 object-cover"
                        />
                        <div className="px-2 py-1 text-[11px] text-gray-500 flex justify-between">
                          <span>{new Date(snap.capturedAt).toLocaleTimeString()}</span>
                          <span className="uppercase">{snap.provider}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400 text-center py-4">No webcam snapshots captured.</p>
                )}
              </div>

              <div className="bg-white rounded-xl border p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold">Monitoring Events</h3>
                  <span className="text-sm text-gray-500">{monitoringEvents.length} event(s)</span>
                </div>
                {monitoringEvents.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No monitoring violations detected.</p>
                ) : (
                  <div className="space-y-2">
                    {monitoringEvents.map((e, i) => (
                      <div key={i} className="flex items-start gap-3 p-3 bg-orange-50 border border-orange-100 rounded-lg">
                        <span className="text-orange-500 text-lg mt-0.5">⚠</span>
                        <div>
                          <p className="text-sm font-medium text-gray-800 capitalize">{e.type.replace(/_/g, " ")}</p>
                          <p className="text-xs text-gray-500">{e.description}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{new Date(e.timestamp).toLocaleString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-xs text-gray-400 italic mt-4">
                  Note: Monitoring events are logged for transparency and human review. They do not automatically affect the candidate's evaluation score.
                </p>
              </div>

              {/* Full event log */}
              <div className="bg-white rounded-xl border p-5">
                <h3 className="font-semibold mb-4">Full Interview Timeline</h3>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {(events || []).map((e, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm py-1.5 border-b last:border-0">
                      <span className="text-xs text-gray-400 w-32 flex-shrink-0">
                        {new Date(e.timestamp).toLocaleTimeString()}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 capitalize">
                        {e.type.replace(/_/g, " ")}
                      </span>
                      <span className="text-gray-600 text-xs">{e.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
