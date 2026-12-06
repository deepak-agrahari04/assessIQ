import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;

export default function AIInterviewCandidateDashboard() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialToken = searchParams.get("token") || "";
  const [lookupInput, setLookupInput] = useState(initialToken);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialToken));
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all"); // all | eligible | upcoming | completed

  const loadDashboard = async (queryValue) => {
    if (!queryValue?.trim()) return;
    setLoading(true);
    setError("");
    try {
      const token = queryValue.trim();
      const r = await axios.get(`${API}/candidate/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setData({ ...r.data, token });
    } catch (err) {
      setError(err.response?.data?.message || "Could not find an interview for this invitation token.");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      loadDashboard(initialToken);
    }
  }, [initialToken]);

  const interviews = data?.interviews || [];
  const filtered = interviews.filter((inv) => {
    if (filter === "eligible") return inv.eligible;
    if (filter === "upcoming") return inv.status === "Pending" && !inv.isExpired;
    if (filter === "completed") return ["Completed", "Shortlisted", "Rejected", "Disqualified"].includes(inv.status);
    return true;
  });

  const statusColors = {
    Pending: "bg-yellow-100 text-yellow-700",
    Started: "bg-blue-100 text-blue-700",
    Completed: "bg-green-100 text-green-700",
    Expired: "bg-gray-100 text-gray-600",
    Shortlisted: "bg-emerald-100 text-emerald-700",
    Rejected: "bg-red-100 text-red-700",
    Disqualified: "bg-red-200 text-red-900",
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-slate-50">
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/")} className="text-gray-500 hover:text-gray-700">←</button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Candidate Interview Dashboard</h1>
            <p className="text-sm text-gray-500">View the AI interview linked to your invitation</p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {/* Lookup box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadDashboard(lookupInput);
          }}
          className="bg-white rounded-2xl border p-5 flex flex-col sm:flex-row gap-3"
        >
          <input
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Enter your invitation token"
            className="flex-1 border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={loading || !lookupInput.trim()}
            className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Find Interview"}
          </button>
        </form>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">{error}</div>
        )}

        {data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-gray-900">
                  {data.candidateName ? `${data.candidateName}'s Interviews` : data.candidateEmail}
                </h2>
                <p className="text-xs text-gray-500">{interviews.length} assigned interview(s)</p>
              </div>
              <div className="flex gap-1 bg-white border rounded-lg p-1">
                {[
                  { key: "all", label: "All" },
                  { key: "eligible", label: "Eligible to Start" },
                  { key: "upcoming", label: "Upcoming" },
                  { key: "completed", label: "Completed" },
                ].map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setFilter(t.key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      filter === t.key ? "bg-indigo-600 text-white" : "text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="bg-white rounded-2xl border p-12 text-center text-gray-500 text-sm">
                No interviews found in this category.
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((inv) => {
                  const iv = inv.interviewId;
                  return (
                    <div key={inv._id} className="bg-white rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="font-bold text-gray-900">{iv.title}</h3>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[inv.isExpired && inv.status === "Pending" ? "Expired" : inv.status]}`}>
                            {inv.isExpired && inv.status === "Pending" ? "Expired" : inv.status}
                          </span>
                        </div>
                        <p className="text-sm text-indigo-600 font-medium mb-2">{iv.jobRole}</p>
                        <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                          <span>⏱ {iv.durationMinutes} min</span>
                          <span>❓ {iv.numberOfQuestions} questions</span>
                          <span>📊 {iv.difficulty}</span>
                          <span>Attempts: {inv.attemptCount}/{iv.maxAttempts}</span>
                          {inv.expiresAt && <span>Expires: {new Date(inv.expiresAt).toLocaleDateString()}</span>}
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        {inv.eligible ? (
                          <button
                            onClick={() => navigate(`/ai-interview/join/${encodeURIComponent(data.token)}`)}
                            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700"
                          >
                            Start Interview →
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400 font-medium">
                            {inv.isExpired ? "Expired" : inv.maxReached ? "Completed / Max Attempts" : inv.status}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
