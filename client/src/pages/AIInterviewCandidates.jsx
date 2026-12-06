import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;

export default function AIInterviewCandidates() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    axios
      .get(`${API}/${id}/candidates`, { withCredentials: true })
      .then((r) => setData(r.data))
      .catch(() => setError("Failed to load candidates"))
      .finally(() => setLoading(false));
  }, [id]);

  const handleStatusUpdate = async (invitationId, status) => {
    setUpdating(invitationId);
    try {
      await axios.put(`${API}/candidate/status`, { invitationId, status }, { withCredentials: true });
      setData((prev) => ({
        ...prev,
        candidates: prev.candidates.map((c) =>
          c._id === invitationId ? { ...c, status } : c
        ),
      }));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to update status");
    } finally {
      setUpdating(null);
    }
  };

  const toggleSelect = (cid) => {
    setSelectedIds((prev) =>
      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
    );
  };

  const statusColors = {
    Pending: "bg-yellow-100 text-yellow-700",
    Started: "bg-blue-100 text-blue-700",
    Completed: "bg-green-100 text-green-700",
    Expired: "bg-gray-100 text-gray-700",
    Shortlisted: "bg-emerald-100 text-emerald-700",
    Rejected: "bg-red-100 text-red-700",
    Disqualified: "bg-red-200 text-red-900",
  };

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-600">Loading candidates...</p>
        </div>
      </div>
    );

  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-red-600">{error}</div>
      </div>
    );

  const { interview, candidates } = data || {};
  const completedWithReports = (candidates || []).filter((c) => c.report);
  const comparedCandidates =
    selectedIds.length >= 2
      ? (candidates || []).filter((c) => selectedIds.includes(c._id) && c.report)
      : completedWithReports;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(`/ai-interview/${id}`)} className="text-gray-500 hover:text-gray-700">
            ←
          </button>
          <div>
            <h1 className="text-xl font-bold">{interview?.title}</h1>
            <p className="text-sm text-gray-500">{interview?.jobRole} · {candidates?.length || 0} candidate(s)</p>
          </div>
        </div>
        {completedWithReports.length >= 2 && (
          <button
            onClick={() => setShowCompare((s) => !s)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              showCompare
                ? "bg-gray-800 text-white"
                : "bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
          >
            {showCompare ? "← Back to List" : `Compare Candidates (${selectedIds.length >= 2 ? selectedIds.length : completedWithReports.length})`}
          </button>
        )}
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {!candidates?.length ? (
          <div className="bg-white rounded-xl border p-12 text-center">
            <div className="text-5xl mb-4">📧</div>
            <h3 className="text-lg font-semibold text-gray-700 mb-2">No Candidates Yet</h3>
            <p className="text-gray-500 mb-4">Go back and invite candidates to this interview.</p>
            <button
              onClick={() => navigate(`/ai-interview/${id}`)}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              Back to Interview
            </button>
          </div>
        ) : showCompare ? (
          <div className="bg-white rounded-xl border overflow-hidden">
            <div className="p-5 border-b flex items-center justify-between">
              <div>
                <h2 className="font-bold text-lg">Candidate Comparison</h2>
                <p className="text-xs text-gray-500">
                  Side-by-side comparison of AI evaluation scores (decision support only — manual review recommended)
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                  <tr>
                    <th className="text-left px-4 py-3">Candidate</th>
                    <th className="text-center px-3 py-3">Overall</th>
                    <th className="text-center px-3 py-3">Technical</th>
                    <th className="text-center px-3 py-3">Communication</th>
                    <th className="text-center px-3 py-3">Problem Solving</th>
                    <th className="text-center px-3 py-3">Avg Latency</th>
                    <th className="text-center px-3 py-3">Monitoring Events</th>
                    <th className="text-center px-3 py-3">AI Note</th>
                    <th className="text-center px-3 py-3">Status</th>
                    <th className="text-right px-4 py-3">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {comparedCandidates.map((c) => (
                    <tr key={c._id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">{c.candidateName}</div>
                        <div className="text-xs text-gray-500">{c.candidateEmail}</div>
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-indigo-600">{c.report.overallScore}/10</td>
                      <td className="px-3 py-3 text-center">{c.report.technicalScore}/10</td>
                      <td className="px-3 py-3 text-center">{c.report.communicationScore}/10</td>
                      <td className="px-3 py-3 text-center">{c.report.problemSolvingScore}/10</td>
                      <td className="px-3 py-3 text-center">
                        {typeof c.report.avgResponseLatencySeconds === "number"
                          ? `${c.report.avgResponseLatencySeconds}s`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-center">{c.report.monitoringEventCount ?? 0}</td>
                      <td className="px-3 py-3 text-center">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 font-medium">
                          {c.report.recommendation}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[c.status]}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/ai-interview/report/${c.lastSessionId?._id || c.lastSessionId}`}
                          className="text-indigo-600 hover:underline font-medium text-xs"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {completedWithReports.length >= 2 && (
              <p className="text-xs text-gray-500">
                Tip: Select 2 or more completed candidates using checkboxes to compare specific candidates, or click "Compare Candidates" above to compare all completed candidates.
              </p>
            )}
            {candidates.map((c) => (
              <div key={c._id} className="bg-white rounded-xl border p-5 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3 flex-1">
                  {c.report && (
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(c._id)}
                      onChange={() => toggleSelect(c._id)}
                      className="mt-2.5 h-4 w-4 rounded border-gray-300 text-indigo-600"
                      title="Select to compare"
                    />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm">
                        {c.candidateName?.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">{c.candidateName}</p>
                        <p className="text-sm text-gray-500">{c.candidateEmail}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-2 ml-12">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[c.status] || "bg-gray-100 text-gray-700"}`}>
                        {c.status}
                      </span>
                      {c.report && (
                        <>
                          <span className="text-xs text-gray-600">
                            Score: <strong>{c.report.overallScore}/10</strong>
                          </span>
                          <span className="text-xs text-gray-500">
                            Events: {c.report.monitoringEventCount ?? 0}
                          </span>
                        </>
                      )}
                      <span className="text-xs text-gray-400">
                        Invited {new Date(c.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {c.lastSessionId && (
                    <Link
                      to={`/ai-interview/report/${c.lastSessionId._id || c.lastSessionId}`}
                      className="px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-sm hover:bg-indigo-100"
                    >
                      View Report
                    </Link>
                  )}
                  {(c.status === "Completed" || c.status === "Shortlisted" || c.status === "Rejected") && (
                    <>
                      <button
                        disabled={updating === c._id || c.status === "Shortlisted"}
                        onClick={() => handleStatusUpdate(c._id, "Shortlisted")}
                        className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm hover:bg-emerald-100 disabled:opacity-50"
                      >
                        Shortlist
                      </button>
                      <button
                        disabled={updating === c._id || c.status === "Rejected"}
                        onClick={() => handleStatusUpdate(c._id, "Rejected")}
                        className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-sm hover:bg-red-100 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
